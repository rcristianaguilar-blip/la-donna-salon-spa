create function public.ld_settings() returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 perform ld_private.require_admin();
 return jsonb_build_object(
  'staff',coalesce((select jsonb_agg(p order by position) from ld_private.staff p),'[]'),
  'services',coalesce((select jsonb_agg(s order by position) from ld_private.services s),'[]'),
  'shifts',coalesce((select jsonb_agg(h order by weekday) from ld_private.shifts h),'[]'),
  'blocks',coalesce((select jsonb_agg(b order by starts) from ld_private.blocks b where active and ends>now()),'[]'),
  'rules',(select to_jsonb(s) from ld_private.settings s));
end $$;

create function ld_private.manage(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare kind text:=q->>'kind'; k text:=nullif(q->>'id',''); p text:=q->>'staff'; n text:=btrim(q->>'name');
 image text:=btrim(q->>'photo'); active_value boolean:=(q->>'active')::boolean;
 x timestamptz; y timestamptz; h ld_private.shifts; r jsonb;
begin
 perform ld_private.require_admin();
 if kind='staff' then
   if k is null then
    insert into ld_private.staff(name,specialty,photo,active) values(n,btrim(q->>'specialty'),image,active_value) returning id into k;
    insert into ld_private.shifts(staff_id,weekday) select k, d from generate_series(1,7) d;
   else
    perform 1 from ld_private.staff where id=k for update;
    if not found then raise exception 'LD_STALE'; end if;
    if not active_value and exists(select from ld_private.bookings where staff_id=k and ends>now() and status in ('pendiente','confirmada'))
      then raise exception 'LD_FUTURE'; end if;
    update ld_private.staff set name=n,specialty=btrim(q->>'specialty'),photo=image,active=active_value where id=k;
   end if;
 elsif kind='service' then
   if k is null then
    insert into ld_private.services(name,detail,duration,price,photo,active)
     values(n,btrim(q->>'detail'),(q->>'duration')::int,(q->>'price')::numeric,image,active_value) returning id into k;
   else
    update ld_private.services set name=n,detail=btrim(q->>'detail'),duration=(q->>'duration')::int,
      price=(q->>'price')::numeric,photo=image,active=active_value where id=k;
    if not found then raise exception 'LD_STALE'; end if;
   end if;
 elsif kind='rules' then
   update ld_private.settings set notice_minutes=(q->>'notice_minutes')::int, horizon_days=(q->>'horizon_days')::int where singleton;
 elsif kind in ('week','block','unblock') then
   perform 1 from ld_private.staff where id=p for update;
   if not found then raise exception 'LD_STALE'; end if;
   if kind='week' then
     if jsonb_array_length(q->'days') is distinct from 7 or
       (select count(distinct (z->>'weekday')::int) from jsonb_array_elements(q->'days') z)<>7 then raise exception 'LD_INVALID'; end if;
     for r in select value from jsonb_array_elements(q->'days') loop
      update ld_private.shifts set enabled=(r->>'enabled')::boolean,opens=(r->>'opens')::int,closes=(r->>'closes')::int,
       pause_start=(r->>'pause_start')::int,pause_end=(r->>'pause_end')::int
       where staff_id=p and weekday=(r->>'weekday')::int returning * into h;
      if not found then raise exception 'LD_INVALID'; end if;
      if exists(select from ld_private.bookings b where staff_id=p and ends>now() and status in ('pendiente','confirmada')
       and extract(isodow from starts at time zone 'America/Lima')=h.weekday
       and (not h.enabled or starts<ld_private.at_lima((starts at time zone 'America/Lima')::date,h.opens)
        or ends>ld_private.at_lima((starts at time zone 'America/Lima')::date,h.closes)
        or (h.pause_start is not null and starts<ld_private.at_lima((starts at time zone 'America/Lima')::date,h.pause_end)
         and ends>ld_private.at_lima((starts at time zone 'America/Lima')::date,h.pause_start))))
       then raise exception 'LD_FUTURE'; end if;
     end loop;
   elsif kind='block' then
    x:=(q->>'starts')::timestamp at time zone 'America/Lima'; y:=(q->>'ends')::timestamp at time zone 'America/Lima';
    if y<=x or y<=now() or not isfinite(x) or not isfinite(y) then raise exception 'LD_INVALID'; end if;
    if exists(select from ld_private.bookings where staff_id=p and starts<y and ends>x and status in ('pendiente','confirmada'))
      then raise exception 'LD_FUTURE'; end if;
    insert into ld_private.blocks(staff_id,starts,ends,reason) values(p,x,y,btrim(q->>'reason')) returning id::text into k;
   else
    update ld_private.blocks set active=false where id=k::uuid and staff_id=p and active;
    if not found then raise exception 'LD_STALE';end if;
   end if;
 else raise exception 'LD_INVALID';
 end if;
 return jsonb_build_object('ok',true,'id',k);
end $$;
create function public.ld_manage(q jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$select ld_private.manage(q)$$;
revoke execute on function public.ld_settings(),public.ld_manage(jsonb),ld_private.manage(jsonb) from public,anon,authenticated;
grant execute on function public.ld_settings(),public.ld_manage(jsonb),ld_private.manage(jsonb) to authenticated;
notify pgrst, 'reload schema';
