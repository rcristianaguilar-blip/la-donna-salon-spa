-- Solo en SQL Editor como propietario. Reemplaza el marcador por el UUID del usuario invitado.
-- La cuenta debe existir en Auth. El permiso no funciona antes de confirmar el correo.
do $$
declare target uuid := 'REEMPLAZAR_CON_UUID'::uuid;
begin
 if not exists(select from auth.users where id=target and invited_at is not null and email is not null)
   then raise exception 'La cuenta no corresponde a una invitación'; end if;
 if exists(select from ld_private.admins) then raise exception 'El primer administrador ya fue registrado';end if;
 insert into ld_private.admins(user_id) values(target);
end $$;
