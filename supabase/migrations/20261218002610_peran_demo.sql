-- 07C.1 • Entirely synthetic. Match the existing browser demo in EUR.
-- No account, membership, policy or public access is created.
do $demo$
declare
  org constant uuid := 'dd08d32b-78fb-4666-a68d-5b63a633c701';
  label constant text := 'Hermin Co. · Démo Peran';
  -- Reserved provenance marker for simulated rates, not an Auth user.
  seed_actor constant uuid := '34938944-8da6-45fa-bb54-86aacdfbb8bf';
  vendor record;
  period record;
  family uuid;
  category uuid;
  subcat uuid;
  supplier uuid;
  site uuid;
  purchase uuid;
  product uuid;
  line uuid;
  placed date;
  sku text;
  qty integer;
  price numeric;
begin
  insert into peran.organizations(id,name) values (org,label) on conflict (id) do nothing;
  if not found then
    if not exists (select from peran.organizations where id=org and name=label) then
      raise exception 'Demo organization ID collision';
    end if;
    return; -- Never overwrite or top up an existing workspace.
  end if;

  insert into peran.sites(organization_id,code,name) values
    (org,'B2','B2 · Production'), (org,'U3','U3 · Maintenance');
  insert into peran.families(organization_id,name) values
    (org,'Achats directs'), (org,'Achats indirects');
  insert into peran.fx_settings values (org,'EUR');
  insert into peran.fx_rates(organization_id,base_currency,quote_currency,kind,
    period_start,units_per_base,recorded_by)
    select org,'EUR',currency,'budget',make_date(y,1,1),rate,seed_actor
    from generate_series(2023,2026) y cross join (values ('USD',1.10),('GBP',0.80)) r(currency,rate);

  for vendor in select * from (values
    (1,'Splann Logistics','Achats indirects','Logistics','Transport','Fret routier','Fret express','EUR',1,38),
    (2,'Armor Systems','Achats directs','Hardware','Fixations','Vis','Écrou','USD',1.10,26),
    (3,'Penn Ar Tech','Achats directs','Machining','Tournage','Axe','Bague','GBP',0.80,17),
    (4,'Iroise Industries','Achats directs','Electronics','Connectique','Fiche','Embase','EUR',1,11),
    (5,'Kerné Services','Achats indirects','Services','Maintenance','Entretien','Contrôle','EUR',1,8)
  ) v(idx,title,fam,cat,sub,first_item,second_item,currency,rate,weight) loop
    select id into strict family from peran.families where organization_id=org and name=vendor.fam;
    insert into peran.categories(organization_id,family_id,name)
      values (org,family,vendor.cat) returning id into category;
    insert into peran.subcategories(organization_id,category_id,name)
      values (org,category,vendor.sub) returning id into subcat;
    insert into peran.suppliers(organization_id,code,name)
      values (org,lpad(vendor.idx::text,6,'0'),vendor.title) returning id into supplier;
    insert into peran.supplier_sites(organization_id,supplier_id,site_id)
      select org,supplier,id from peran.sites where organization_id=org;
    for n in 0..1 loop
      sku := 'PP-' || (90+vendor.idx*10+n);
      insert into peran.items(organization_id,code,name,subcategory_id)
        values (org,sku,case n when 0 then vendor.first_item else vendor.second_item end,subcat)
        returning id into product;
      insert into peran.supplier_items(organization_id,supplier_id,site_id,item_id)
        select org,supplier,id,product from peran.sites where organization_id=org;
    end loop;

    for period in select * from (values (2023,6800),(2024,9150),(2025,8250),(2026,11200)) p(y,base_eur) loop
      for q in 1..4 loop
        placed := make_date(period.y,3*q-2,10+vendor.idx);
        select id into strict site from peran.sites where organization_id=org
          and code=case when q%2=1 then 'B2' else 'U3' end;
        insert into peran.purchase_orders(organization_id,source_key,order_number,supplier_id,ordered_on,currency)
          values (org,'DEMO:100',concat('45',period.y,'00',vendor.idx,q),supplier,placed,vendor.currency)
          returning id into purchase;
        for n in 0..1 loop
          sku := 'PP-' || (90+vendor.idx*10+n);
          select id into strict product from peran.items where organization_id=org and code=sku;
          -- Quarterly shares 10/20/30/40%. Keep the original 2:1 split between items.
          qty := vendor.weight*q*(2-n);
          price := period.base_eur*vendor.rate/10;
          insert into peran.purchase_order_lines(organization_id,source_key,order_id,line_no,site_id,
            source_item,description,item_id,quantity,order_unit,net_price,price_unit,price_uom,net_amount,source_as_of)
            values (org,'DEMO:100',purchase,10*(n+1),site,
              case when vendor.idx=3 and n=1 then null else sku end,
              case when vendor.idx=3 and n=1 then 'OP tournage bague PP-121' else sku end,
              product,qty,'EA',price,1,'EA',qty*price,placed::timestamp at time zone 'UTC')
            returning id into line;
          insert into peran.goods_receipts(organization_id,source_key,line_id,document_year,
            document_number,document_line,posted_on,quantity,unit)
            values (org,'DEMO:100',line,period.y,concat('50',period.y,'00',vendor.idx,q),n+1,placed+10,qty,'EA');
        end loop;
      end loop;
    end loop;
  end loop;
end;
$demo$;
