-- Los propietarios originales se mantienen. Las citas de invitados no crean usuarios en Auth.
create extension if not exists pgcrypto with schema extensions;
alter table ld_private.bookings alter column client_id drop not null;

-- La huella del enlace queda fuera de la tabla que consulta el administrador.
create table ld_private.booking_links (
 booking_id uuid primary key references ld_private.bookings(id) on delete restrict,
 token_hash bytea not null unique check (octet_length(token_hash)=32),
 revoked_at timestamptz
);
alter table ld_private.booking_links enable row level security;
create policy no_direct_links on ld_private.booking_links as restrictive
 for all to anon,authenticated using (false) with check (false);
revoke all on ld_private.booking_links from public,anon,authenticated;
create index ld_guest_created on ld_private.bookings(phone,created_at) where client_id is null;

-- Preservar el nombre y celular de un invitado al reprogramar desde administración.
create or replace function ld_private.book(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); b ld_private.bookings; pro ld_private.staff; svc ld_private.services;
 edit uuid:=(q->>'id')::uuid; p text:=q->>'staff'; s text:=q->>'service';
 d date:=(q->>'day')::date; m int:=(q->>'time')::int;
 who text:=btrim(q->>'name'); tel text:=q->>'phone'; mail text; manager boolean:=ld_private.is_admin();
begin
 select email into mail from auth.users where id=uid and email_confirmed_at is not null;
 if uid is null or mail is null then raise exception 'LD_AUTH' using errcode='42501'; end if;
 if d is null or m is null or m not between 480 and 1319 or m%30<>0 then raise exception 'LD_INVALID'; end if;
 if edit is not null then
   select * into b from ld_private.bookings where id=edit and (client_id=uid or manager) for update;
   if not found then raise exception 'LD_FORBIDDEN' using errcode='42501'; end if;
   if b.revision is distinct from (q->>'revision')::int or b.status not in ('pendiente','confirmada') then raise exception 'LD_STALE'; end if;
   if not manager and b.starts<=clock_timestamp()+make_interval(mins=>(select notice_minutes from ld_private.settings)) then raise exception 'LD_NOTICE'; end if;
 end if;
 -- El bloqueo compartido admite reservas concurrentes y se coordina con la edición de turnos.
 select * into pro from ld_private.staff where id=p and active for share;
 select * into svc from ld_private.services where id=s and active for share;
 if pro.id is null or svc.id is null then raise exception 'LD_INACTIVE'; end if;
 if b.service_id=s then svc.price:=b.price; svc.duration:=b.duration; end if;
 if svc.price is distinct from (q->>'price')::numeric or svc.duration is distinct from (q->>'duration')::int then raise exception 'LD_TERMS'; end if;
 if not ld_private.free(p,d,m,svc.duration,edit) then raise exception 'LD_TAKEN'; end if;
 if edit is not null and manager and b.client_id is distinct from uid then
    who:=b.client_name;tel:=b.phone;
 else
   if who is null or tel is null or length(who) not between 2 and 80 or tel !~ '^9[0-9]{8}$' then raise exception 'LD_INVALID'; end if;
   insert into ld_private.clients(user_id,name,phone,email) values(uid,who,tel,mail)
   on conflict(user_id) do update set name=excluded.name,phone=excluded.phone,email=excluded.email,changed_at=now();
 end if;
 if edit is null then
   insert into ld_private.bookings(client_id,staff_id,service_id,starts,ends,duration,price,staff_name,service_name,client_name,phone)
    values(uid,p,s,ld_private.at_lima(d,m),ld_private.at_lima(d,m+svc.duration),svc.duration,svc.price,pro.name,svc.name,who,tel)
    returning * into b;
 else
   update ld_private.bookings set staff_id=p,service_id=s,staff_name=pro.name,service_name=svc.name,
     starts=ld_private.at_lima(d,m),ends=ld_private.at_lima(d,m+svc.duration),duration=svc.duration,
     price=svc.price,status=case when manager then b.status else 'pendiente' end,
     client_name=who,phone=tel,revision=revision+1,updated_at=now() where id=edit returning * into b;
 end if;
 return to_jsonb(b);
exception when exclusion_violation then raise exception 'LD_TAKEN';
end $$;


-- Solo los campos de la cita. Sin perfil, historial, clave ni huella.
create function ld_private.guest_ticket(b ld_private.bookings) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
   'id',b.id,'revision',b.revision,'staff_id',b.staff_id,'service_id',b.service_id,
   'staff_name',b.staff_name,'service_name',b.service_name,'duration',b.duration,
   'status',b.status,'price',b.price,'starts',b.starts,'ends',b.ends,'created_at',b.created_at,
   'client_name',b.client_name,'phone',b.phone);
$$;
revoke execute on function ld_private.guest_ticket(ld_private.bookings) from public, anon, authenticated;

-- Mismo resultado para los enlaces ausentes, revocados, caducados y no reconocidos.
create function ld_private.guest_target(secret text) returns uuid
language plpgsql stable security invoker set search_path='' as $$
declare target uuid;
begin
 if length(secret)=64 and secret ~ '^[0-9a-f]{64}$' then
   select b.id into target from ld_private.booking_links l
   join ld_private.bookings b on b.id=l.booking_id
   where l.token_hash=sha256(convert_to(secret,'UTF8')) and l.revoked_at is null
   and b.client_id is null and b.ends+interval '7 days'>statement_timestamp();
 end if;
 if target is null then raise exception 'LD_LINK' using errcode='42501'; end if;
 return target;
end $$;
revoke execute on function ld_private.guest_target(text) from public, anon, authenticated;

-- El calendario solo puede descontar la cita autorizada por el enlace.
create or replace function ld_private.slots(q jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 p text:=q->>'staff'; s text:=q->>'service'; d date:=(q->>'day')::date;
 skip uuid:=(q->>'id')::uuid; n int; oldrow ld_private.bookings;
begin
 if q ? 'token' then
   if skip is not null then raise exception 'LD_LINK' using errcode='42501'; end if;
   skip:=ld_private.guest_target(q->>'token');
   select * into oldrow from ld_private.bookings where id=skip and status in ('pendiente','confirmada');
   if not found then raise exception 'LD_STALE'; end if;
 elsif skip is not null then
   select * into oldrow from ld_private.bookings where id=skip and auth.uid() is not null
    and (client_id=auth.uid() or ld_private.is_admin()) and status in ('pendiente','confirmada');
   if not found then raise exception 'LD_FORBIDDEN' using errcode='42501'; end if;
 end if;
 select duration into n from ld_private.services where id=s and active;
 if n is null or not exists(select from ld_private.staff where id=p and active) then return '[]'::jsonb; end if;
 if oldrow.service_id=s then n:=oldrow.duration; end if;
 if d is null or d<(now() at time zone 'America/Lima')::date-7 or d>(now() at time zone 'America/Lima')::date+365 then return '[]';end if;
 return (select jsonb_agg(jsonb_build_object('day',d+i,'time',m,'available',ld_private.free(p,d+i,m,n,skip)) order by i,m)
   from generate_series(0,6) i cross join generate_series(480,1320-n,30) m);
end $$;


create function ld_private.guest(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=q->>'action'; secret text; target uuid; b ld_private.bookings;
 pro ld_private.staff; svc ld_private.services; d date; m int;
 who text; tel text;
begin
 if op is null or op not in ('create','view','move','cancel') or octet_length(q::text)>4096
   then raise exception 'LD_INVALID'; end if;
 if q ?| array['id','client_id','booking_id','owner','status','admin','role','ends','starts','token_hash']
   then raise exception 'LD_INVALID'; end if;
 if op<>'create' then
   target:=ld_private.guest_target(q->>'token');
   if op='view' then
     select * into strict b from ld_private.bookings where id=target and client_id is null;
     return ld_private.guest_ticket(b);
   end if;
   select * into b from ld_private.bookings where id=target and client_id is null for update;
   if not found or b.status not in ('pendiente','confirmada')
      or b.revision is distinct from (q->>'revision')::integer then raise exception 'LD_STALE'; end if;
   if b.starts<=clock_timestamp()+make_interval(mins=>(select notice_minutes from ld_private.settings))
      then raise exception 'LD_NOTICE'; end if;
   if op='cancel' then
     update ld_private.bookings set status='cancelada',revision=revision+1,updated_at=now()
     where id=target returning * into b;
     return ld_private.guest_ticket(b);
   end if;
 else
   if q ?| array['token','revision'] then raise exception 'LD_INVALID'; end if;
 end if;

 who:=btrim(regexp_replace(q->>'name','[[:space:]]+',' ','g')); tel:=q->>'phone';
 if jsonb_typeof(q->'name') is distinct from 'string' or jsonb_typeof(q->'phone') is distinct from 'string'
    or length(who) not between 2 and 80 or who ~ '[[:cntrl:]<>]' or who ~ '[0-9]'
    or length(regexp_replace(who,'[ .’''-]','','g'))<2 or tel !~ '^9[0-9]{8}$'
    or q->>'day' is null or q->>'day' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or q->>'time' is null or q->>'time' !~ '^[0-9]{3,4}$'
   then raise exception 'LD_INVALID'; end if;
 d:=(q->>'day')::date; m:=(q->>'time')::int;
 if m not between 480 and 1319 or m%30<>0 then raise exception 'LD_INVALID'; end if;
 select * into pro from ld_private.staff where id=q->>'staff' and active for share;
 select * into svc from ld_private.services where id=q->>'service' and active for share;
 if pro.id is null or svc.id is null then raise exception 'LD_INACTIVE'; end if;
 if svc.id=b.service_id then svc.price:=b.price; svc.duration:=b.duration; end if;
 if svc.duration is distinct from (q->>'duration')::integer or svc.price is distinct from (q->>'price')::numeric
    then raise exception 'LD_TERMS'; end if;
 if not ld_private.free(pro.id,d,m,svc.duration,target) then raise exception 'LD_TAKEN'; end if;
 if op='create' then
   -- Freno de ráfagas por número. El teléfono no es prueba de identidad.
   perform pg_advisory_xact_lock(736301,tel::integer);
   if (select count(*) from ld_private.bookings where client_id is null and phone=tel
        and created_at>=clock_timestamp()-interval '1 minute')>=5 then raise exception 'LD_LIMIT'; end if;
   insert into ld_private.bookings
     (client_id,staff_id,service_id,starts,ends,duration,price,staff_name,service_name,client_name,phone)
   values(null,pro.id,svc.id,ld_private.at_lima(d,m),ld_private.at_lima(d,m+svc.duration),
          svc.duration,svc.price,pro.name,svc.name,who,tel) returning * into b;
   secret:=encode(extensions.gen_random_bytes(32),'hex');
   insert into ld_private.booking_links(booking_id,token_hash) values(b.id,sha256(convert_to(secret,'UTF8')));
   return ld_private.guest_ticket(b)||jsonb_build_object('token',secret);
 end if;
 update ld_private.bookings set staff_id=pro.id,service_id=svc.id,staff_name=pro.name,service_name=svc.name,
   starts=ld_private.at_lima(d,m),ends=ld_private.at_lima(d,m+svc.duration),duration=svc.duration,
   price=svc.price,status='pendiente',client_name=who,phone=tel,revision=revision+1,updated_at=now()
 where id=target and client_id is null returning * into strict b;
 return ld_private.guest_ticket(b);
exception
 when exclusion_violation then raise exception 'LD_TAKEN';
 when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range
 then raise exception 'LD_INVALID';
end $$;
create function public.ld_guest(q jsonb) returns jsonb language sql volatile security invoker set search_path=''
 as $$select ld_private.guest(q)$$;
revoke execute on function ld_private.guest(jsonb),public.ld_guest(jsonb) from public,anon,authenticated;
grant execute on function ld_private.guest(jsonb),public.ld_guest(jsonb) to anon,authenticated;
notify pgrst,'reload schema';
