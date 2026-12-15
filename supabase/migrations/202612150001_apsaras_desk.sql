begin;
-- Slots are inventory positions, not hotel door numbers.
create table public.apsaras_stays (
 id uuid primary key default gen_random_uuid(),
 slot integer not null check(slot between 1 and 25),
 guest text not null check(length(trim(guest)) between 1 and 120),
 channel text not null check(channel in ('Direct','Agoda','Booking.com','Expedia','Trip.com','Agency')),
 arrival date not null, departure date not null,
 check(isfinite(arrival) and isfinite(departure) and departure-arrival between 1 and 365),
 total numeric(12,2) not null check(total>0 and total<'Infinity'::numeric),
 paid numeric(12,2) not null check(paid between 0 and total),
 status text not null check(status in ('hold','confirmed','in_house','departed','cancelled')),
 revision int not null default 1,
 exclude using gist (int4range(slot,slot,'[]') with &&, daterange(arrival,departure,'[)') with &&)
 where(status <> 'cancelled')
);
create unique index one_in_house_per_slot on public.apsaras_stays(slot) where status='in_house';
create table public.apsaras_stay_events(
 event_id bigint generated always as identity primary key,
 stay_id uuid not null references public.apsaras_stays,
 actor uuid not null, recorded_at timestamptz not null default now(),
 snapshot jsonb not null
);
alter table public.apsaras_stays enable row level security;
alter table public.apsaras_stay_events enable row level security;
revoke all on public.apsaras_stays,public.apsaras_stay_events from public, anon, authenticated;
grant select on public.apsaras_stays to authenticated;
create policy desk_read on public.apsaras_stays for select to authenticated
 using(public.portal_role('apsaras-tribe') is not null);
create function public.apsaras_write_stay(
 ref uuid, expected integer, room_slot integer, guest_name text, source_name text,
 starts date, ends date, amount numeric, received numeric, next_status text
) returns text language plpgsql security definer set search_path='' as $$
declare prev public.apsaras_stays; saved public.apsaras_stays;
today date := (now() at time zone 'Asia/Manila')::date;
begin
 if auth.uid() is null or coalesce(public.portal_role('apsaras-tribe'),'') not in ('staff','manager','platform_admin') then raise insufficient_privilege; end if;
 if next_status='confirmed' and source_name='Direct' and received<=0 then return 'payment'; end if;
 if ref is null then
   if next_status not in ('hold','confirmed') or starts<today then return 'invalid'; end if;
   insert into public.apsaras_stays(slot,guest,channel,arrival,departure,total,paid,status)
   values(room_slot,trim(guest_name),source_name,starts,ends,amount,received,next_status) returning * into saved;
 else
   select * into prev from public.apsaras_stays where id=ref for update;
   if not found or prev.revision is distinct from expected then return 'stale'; end if;
   if prev.status in ('departed','cancelled') or
     (prev.status='hold' and next_status not in ('hold','confirmed','cancelled')) or
     (prev.status='confirmed' and next_status not in ('confirmed','in_house','cancelled')) or
     (prev.status='in_house' and next_status not in ('in_house','departed')) then return 'invalid'; end if;
   if received<prev.paid or source_name<>prev.channel then return 'invalid'; end if;
   if next_status='cancelled' then
     update public.apsaras_stays set status='cancelled',revision=revision+1 where id=ref returning * into saved;
   else
     if (next_status='in_house' and prev.status='confirmed' and (starts<>today or ends<=today))
       or (prev.status='in_house' and (starts<>prev.arrival or room_slot<>prev.slot or ends<today))
       or (next_status='departed' and (ends<>today or received<>amount))
       or (prev.status<>'in_house' and starts<today) then return 'invalid'; end if;
     update public.apsaras_stays set slot=room_slot,guest=trim(guest_name),arrival=starts,departure=ends,
      total=amount,paid=received,status=next_status,revision=revision+1 where id=ref returning * into saved;
   end if;
 end if;
 insert into public.apsaras_stay_events(stay_id,actor,snapshot) values(saved.id,auth.uid(),to_jsonb(saved));
 return 'saved';
exception when unique_violation or exclusion_violation then return 'overlap';
 when check_violation or not_null_violation or numeric_value_out_of_range then return 'invalid';
end $$;
revoke all on function public.apsaras_write_stay(uuid,integer,integer,text,text,date,date,numeric,numeric,text) from public,anon;
grant execute on function public.apsaras_write_stay(uuid,integer,integer,text,text,date,date,numeric,numeric,text) to authenticated;
commit;
