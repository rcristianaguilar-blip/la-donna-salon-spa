-- Las horas se calculan en Lima y se almacenan como instantes con zona.
create function ld_private.at_lima(d date, mins int) returns timestamptz
language sql immutable strict set search_path='' as $$
  select (d+make_interval(mins=>mins)) at time zone 'America/Lima'
$$;

create function ld_private.free(p text, d date, m int, n int, skip uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select m%30=0 and m>=480 and m+n<=1320 and ld_private.at_lima(d,m)>statement_timestamp()
  and d<=(statement_timestamp() at time zone 'America/Lima')::date+(select horizon_days from ld_private.settings)
  and exists(select from ld_private.shifts h where h.staff_id=p and h.enabled
    and h.weekday=extract(isodow from d) and m>=h.opens and m+n<=h.closes
    and (h.pause_start is null or m>=h.pause_end or m+n<=h.pause_start))
  and not exists(select from ld_private.blocks b where b.staff_id=p and b.active
    and b.starts<ld_private.at_lima(d,m+n) and b.ends>ld_private.at_lima(d,m))
  and not exists(select from ld_private.bookings b where b.staff_id=p and b.id is distinct from skip
    and b.status in ('pendiente','confirmada') and tstzrange(b.starts,b.ends,'[)') &&
    tstzrange(ld_private.at_lima(d,m),ld_private.at_lima(d,m+n),'[)'))
$$;

create function public.ld_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'staff',coalesce((select jsonb_agg(s order by position) from ld_private.staff s where active),'[]'),
  'services',coalesce((select jsonb_agg(s order by position) from ld_private.services s where active),'[]'),
  'rules',(select to_jsonb(s) from ld_private.settings s))
$$;
create function public.ld_account() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('admin',ld_private.is_admin(),
   'profile',(select jsonb_build_object('name',name,'phone',phone) from ld_private.clients where user_id=auth.uid()))
$$;

-- Solo disponibilidad por intervalo. Ignorar una cita exige acreditar propiedad o rol.
create function ld_private.slots(q jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 p text:=q->>'staff'; s text:=q->>'service'; d date:=(q->>'day')::date;
 skip uuid:=(q->>'id')::uuid; n int; oldrow ld_private.bookings;
begin
 if skip is not null then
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

-- El cliente no elige el propietario, la duración, el importe, el estado ni la hora final.
create function ld_private.book(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
 if edit is not null and manager and b.client_id<>uid then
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

create function ld_private.change_status(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b ld_private.bookings; dest text:=q->>'status'; manager boolean:=ld_private.is_admin();
begin
 if auth.uid() is null then raise exception 'LD_AUTH' using errcode='42501'; end if;
 select * into b from ld_private.bookings where id=(q->>'id')::uuid and (client_id=auth.uid() or manager) for update;
 if not found or (not manager and dest is distinct from 'cancelada') then raise exception 'LD_FORBIDDEN' using errcode='42501'; end if;
 if b.revision is distinct from (q->>'revision')::int or b.status not in ('confirmada','pendiente') then raise exception 'LD_STALE'; end if;
 if not manager and b.starts<=clock_timestamp()+make_interval(mins=>(select notice_minutes from ld_private.settings)) then raise exception 'LD_NOTICE'; end if;
 if dest is null or not(dest='cancelada' or (dest='confirmada' and b.status='pendiente' and b.starts>now())
  or (dest='completada' and b.status='confirmada' and b.starts<=now())) then raise exception 'LD_INVALID'; end if;
 update ld_private.bookings set status=dest,revision=revision+1,updated_at=now() where id=b.id returning * into b;
 return to_jsonb(b);
end $$;

-- La lectura se ejecuta como invocador. RLS restringe las filas incluso con filtros manipulados.
create function public.ld_list(q jsonb) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 manager boolean:=coalesce((q->>'admin')::boolean,false);
 d date:=(q->>'day')::date; offst int:=greatest(0,coalesce((q->>'offset')::int,0));
begin
 if manager then perform ld_private.require_admin(); end if;
 return coalesce((select jsonb_agg(rowdata) from (
   select to_jsonb(b)||jsonb_build_object('history',case when manager then
    (select jsonb_agg(to_jsonb(h)-'actor' order by h.revision desc) from ld_private.history h where h.booking_id=b.id)
    else '[]'::jsonb end) as rowdata
   from ld_private.bookings b where (manager or b.client_id=auth.uid())
     and (d is null or (b.starts>=ld_private.at_lima(d,0) and b.starts<ld_private.at_lima(d+1,0)))
     and (q->>'staff' is null or b.staff_id=q->>'staff')
     and (q->>'service' is null or b.service_id=q->>'service')
     and (q->>'status' is null or b.status=q->>'status')
   order by (b.starts>=now() and b.status in ('pendiente','confirmada')) desc,
    case when b.starts>=now() then b.starts end, b.starts desc,b.id limit 51 offset offst
 ) hits),'[]'::jsonb);
end $$;

create function public.ld_slots(q jsonb) returns jsonb language sql stable security invoker set search_path='' as $$select ld_private.slots(q)$$;
create function public.ld_book(q jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$select ld_private.book(q)$$;
create function public.ld_status(q jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$select ld_private.change_status(q)$$;
revoke execute on function ld_private.at_lima(date,int),ld_private.free(text,date,int,int,uuid),
 ld_private.slots(jsonb),ld_private.book(jsonb),ld_private.change_status(jsonb),
 public.ld_slots(jsonb),public.ld_catalog(),public.ld_account(),public.ld_list(jsonb),public.ld_book(jsonb),public.ld_status(jsonb)
 from public,anon,authenticated;
grant execute on function public.ld_catalog(),public.ld_slots(jsonb),ld_private.slots(jsonb) to anon,authenticated;
grant execute on function ld_private.at_lima(date,int),ld_private.book(jsonb),ld_private.change_status(jsonb),
 public.ld_account(),public.ld_list(jsonb),public.ld_book(jsonb),public.ld_status(jsonb) to authenticated;
