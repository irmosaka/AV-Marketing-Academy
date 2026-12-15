-- AV Intelligence | Full replacement of supply-chain order lines from the user-provided 45-row TV source.
-- NTV excluded. Each source row remains a separate order line; duplicate model codes are intentional.
-- Jalali source order dates are converted to Gregorian SQL dates for the existing DATE column:
-- 1404/09/01 = 2025-11-22; 1405/02/01 = 2026-04-21; 1405/06/31 = 2026-09-22.
begin;
delete from public.supply_order_lines;
insert into public.supply_order_lines
(model_code,product_name,brand,supplier_name,order_group,order_date,quantity,source_status,stage)
values
('42554','65DM4500','DE','Sky','REMAIN Q4(2026)','2025-11-22',1080,'Customs','customs'),
('42556','55DM5000','DE','Sky','REMAIN Q4(2026)','2026-04-21',12000,'In way','in_transit'),
('23892','تلویزیون 50SA710','SN','Chang','REMAIN Q4(2026)','2026-04-21',4000,'In way','in_transit'),
('23872','تلویزیون 55SA710','SN','Chang','REMAIN Q4(2026)','2026-04-21',5500,'In way','in_transit'),
('42486','تلویزیون 55DM4000','DE','Moka','REMAIN Q4(2026)','2026-04-21',13000,'In way','in_transit'),
('42486','تلویزیون 55DM4000','DE','Moka','REMAIN Q4(2026)','2026-04-21',6000,'In way','in_transit'),
('23873','تلویزیون 65SA710','SN','Chang','REMAIN Q4(2026)','2026-04-21',8000,'In way','in_transit'),
('42487','تلویزیون 65DM4000','DE','Moka','REMAIN Q4(2026)','2026-04-21',8000,'In way','in_transit'),
('23874','تلویزیون 75SA710','SN','Chang','REMAIN Q4(2026)','2026-04-21',2500,'In way','in_transit'),
('23872','تلویزیون 55SA710','SN','Chang','REMAIN Q4(2026)','2026-04-21',9500,'CY','origin_yard'),
('42553','65DM5000','DE','Sky','REMAIN Q4(2026)','2026-04-21',6500,'CY','origin_yard'),
('42550','75DM5000','DE','Sky','REMAIN Q4(2026)','2026-04-21',3500,'CY','origin_yard'),
('23828','تلویزیون 65SA800','SN','Chang','Q1(2027) DEY','2026-09-22',4000,'On Production Plan','production_plan'),
('23831','تلویزیون 55SA800','SN','Chang','Q1(2027) DEY','2026-09-22',2000,'On Production Plan','production_plan'),
('23832','تلویزیون 50SA800','SN','Chang','Q1(2027) DEY','2026-09-22',1000,'On Production Plan','production_plan'),
('75W73C','75W73C','PA','Skyworth','Q1(2027) ESF','2026-09-22',1500,'No Action','awaiting_action'),
('65W73C','65W73C','PA','Skyworth','Q1(2027) BAHMAN','2026-09-22',5000,'No Action','awaiting_action'),
('55W73C','55W73C','PA','Skyworth','Q1(2027) ESF','2026-09-22',5500,'No Action','awaiting_action'),
('55W73C','55W73C','PA','Skyworth','Q1(2027) BAHMAN','2026-09-22',3000,'No Action','awaiting_action'),
('50W73C','50W73C','PA','Skyworth','Q1(2027) BAHMAN','2026-09-22',2000,'No Action','awaiting_action'),
('23892','تلویزیون 50SA710','SN','Chang','Q1(2027) DEY','2026-09-22',2500,'On Production Plan','production_plan'),
('23872','تلویزیون 55SA710','SN','Chang','Q1(2027) DEY','2026-09-22',7000,'On Production Plan','production_plan'),
('23872','تلویزیون 55SA710','SN','Chang','Q1(2027) BAHMAN','2026-09-22',8000,'On Production Plan','production_plan'),
('23873','تلویزیون 65SA710','SN','Chang','Q1(2027) DEY','2026-09-22',4000,'On Production Plan','production_plan'),
('23873','تلویزیون 65SA710','SN','Chang','Q1(2027) BAHMAN','2026-09-22',4000,'On Production Plan','production_plan'),
('23874','تلویزیون 75SA710','SN','Chang','Q1(2027) DEY','2026-09-22',2000,'On Production Plan','production_plan'),
('42556','55DM5000','DE','Sky','Q1(2027) BAHMAN','2026-09-22',11000,'No Action','awaiting_action'),
('23825','تلویزیون 75SA800','SN','Chang','Q1(2027) DEY','2026-09-22',1000,'On Production Plan','production_plan'),
('75DM4500L','75DM4500L','DE','Sky','Q1(2027) DEY','2026-09-22',1000,'No Action','awaiting_action'),
('42609','تلویزیون 65DM4100','DE','Moka','Q1(2027) BAHMAN','2026-09-22',3000,'No Action','awaiting_action'),
('65DM4500L','65DM4500L','DE','Sky','Q1(2027) DEY','2026-09-22',7000,'No Action','awaiting_action'),
('42608','تلویزیون 55DM4100','DE','Moka','Q1(2027) BAHMAN','2026-09-22',5000,'No Action','awaiting_action'),
('55DM4500L','55DM4500L','DE','Sky','Q1(2027) DEY','2026-09-22',11000,'No Action','awaiting_action'),
('42607','تلویزیون 50DM4100','DE','Moka','Q1(2027) BAHMAN','2026-09-22',1500,'No Action','awaiting_action'),
('42640','تلویزیون 50-DWG25','DE',null,'Q1(2027) BAHMAN','2026-09-22',1500,'No Action','awaiting_action'),
('50DM5000','50DM5000','DE','Sky','Q1(2027) DEY','2026-09-22',3000,'No Action','awaiting_action'),
('50DM5000','50DM5000','DE','Sky','Q1(2027) BAHMAN','2026-09-22',3000,'No Action','awaiting_action'),
('23892','تلویزیون 50SA710','SN','Chang','Q1(2027) BAHMAN','2026-09-22',2500,'On Production Plan','production_plan'),
('42485','تلویزیون 50DM4000','DE','Moka','Q1(2027) ESF','2026-09-22',3000,'No Action','awaiting_action'),
('23872','تلویزیون 55SA710','SN','Chang','Q1(2027) ESF','2026-09-22',10000,'On Production Plan','production_plan'),
('42486','تلویزیون 55DM4000','DE','Moka','Q1(2027) ESF','2026-09-22',8000,'No Action','awaiting_action'),
('23873','تلویزیون 65SA710','SN','Chang','Q1(2027) ESF','2026-09-22',4000,'On Production Plan','production_plan'),
('42553','65DM5000','DE','Sky','Q1(2027) BAHMAN','2026-09-22',7000,'No Action','awaiting_action'),
('42487','تلویزیون 65DM4000','DE','Moka','Q1(2027) ESF','2026-09-22',3000,'No Action','awaiting_action'),
('42550','75DM5000','DE','Sky','Q1(2027) BAHMAN','2026-09-22',1000,'No Action','awaiting_action');
commit;
