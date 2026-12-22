-- La cuenta de la tienda se elige a mano (npm run cloud:account). Antes entraba la primera que se
-- registrara, y con los registros abiertos esa podia ser la de cualquiera.
drop trigger if exists on_first_store_account on auth.users;
drop function if exists private.add_first_member();
