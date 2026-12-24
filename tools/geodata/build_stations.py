"""Metro, metrobus and railway stations with their real positions -> public/data/stations.json
   python build_stations.py <raw dir> <out dir>"""
import json, sys
LAT0, LON0, M_LAT, M_LON = 31.525, 74.345, 110878.5432, 94977.0017
FIX = {'G.P.O': 'GPO', 'Cordoba Square': 'Qartaba Chowk', 'Kalmah Chowk': 'Kalma Chowk', 'Ichara': 'Ichhra', 'Katchery': 'Kachehri', 'Atari Saroba': 'Attari Saroba', 'Salahudin Road': 'Salahuddin Road', 'Lakshmi': 'Lakshmi Chowk', 'U.E.T': 'UET', 'Moghalpura': 'Mughalpura', 'Lahore Cantonment': 'Lahore Cantt'}
EN = {'علی ٹاؤن': 'Ali Town', 'ٹھوکر نیاز بیگ': 'Thokar Niaz Baig', 'کینال ویو': 'Canal View', 'ہنجروال': 'Hanjarwal', 'وحدت روڈ': 'Wahdat Road', 'اعوان ٹاؤن': 'Awan Town', 'سبزہ زار': 'Sabzazar', 'شاہ نور': 'Shahnoor', 'صلاح الدین روڈ': 'Salahuddin Road', 'بند روڈ': 'Bund Road', 'سمن آباد': 'Samanabad', 'گلشنِ راوی': 'Gulshan-e-Ravi', 'چوبرجی': 'Chauburji', 'انارکلی': 'Anarkali', 'جی-پی-او': 'GPO', 'جی پی او': 'GPO', 'لکشمی': 'Lakshmi Chowk', 'ریلوے اسٹیشن': 'Railway Station', 'سلطان پورہ': 'Sultanpura', 'یو-ای-ٹی': 'UET', 'باغبان پورہ': 'Baghbanpura', 'باغبانپورہ': 'Baghbanpura', 'شالا مار باغ اسٹیشن': 'Shalimar Garden', 'شالا مار باغ': 'Shalimar Garden', 'شالیمار باغ': 'Shalimar Garden', 'پاکستان منٹ': 'Pakistan Mint', 'محمود بوٹی': 'Mahmood Booti', 'سلامت پورہ': 'Salamatpura', 'اسلام پارک': 'Islam Park', 'ڈیرہ گجراں': 'Dera Gujran',
  'لاہور جنکشن': 'Lahore Junction', 'لاہور چھاؤنی': 'Lahore Cantt', 'والٹن': 'Walton', 'کوٹ لکھپت': 'Kot Lakhpat', 'مغلپورہ': 'Mughalpura', 'بادامی باغ': 'Badami Bagh', 'ہربنس پورہ': 'Harbanspura',
  'اٹاری سروبا': 'Attari Saroba', 'کماہاں': 'Kamahan', 'چونگی امر سدھو': 'Chungi Amar Sidhu', 'غازی چوک': 'Ghazi Chowk', 'قینچی': 'Qainchi', 'اتفاق ہسپتال': 'Ittefaq Hospital', 'نصیر آباد': 'Naseerabad', 'ماڈل ٹاؤن': 'Model Town', 'قذافی سٹیڈیم': 'Qaddafi Stadium', 'کلمہ چوک': 'Kalma Chowk', 'کینال': 'Canal', 'قرطبہ چوک': 'Qartaba Chowk', 'اچھرہ': 'Ichhra', 'شمع': 'Shama', 'جناز گاہ': 'Janazgah', 'ایم اے او کالج': 'MAO College', 'سول سیکریٹیریٹ': 'Civil Secretariat', 'کچہری': 'Kachehri', 'شاہدرہ': 'Shahdara', 'بھاٹی چوک': 'Bhati Chowk', 'آزادی چوک': 'Azadi Chowk', 'ٹمبر مارکیٹ': 'Timber Market', 'نیازی چوک': 'Niazi Chowk'}
UNDER = {'Anarkali', 'GPO'}
raw, out = sys.argv[1], sys.argv[2]; S = {}; miss = set()
for f in ('osm_pois.json', 'osm_rail.json', 'osm_nodes_misc.json'):
    d = json.load(open(f'{raw}/{f}')); E = d.get('elements', d) if isinstance(d, dict) else d
    for e in E:
        t = e.get('tags') or {}; ur = t.get('name:ur') or t.get('name') or ''; net = t.get('network', ''); rs = t.get('railway')
        if rs in ('station', 'halt') or (rs == 'platform' and t.get('name')) : k = 'orange' if t.get('station') == 'subway' or t.get('subway') == 'yes' else 'rail'
        elif 'MassTransit Authority' in net and t.get('public_transport') == 'platform': k = 'bus'
        else: continue
        if 'lat' in e: la, lo = e['lat'], e['lon']
        elif e.get('geometry'): g = e['geometry']; la = sum(p['lat'] for p in g) / len(g); lo = sum(p['lon'] for p in g) / len(g)
        else: continue
        en = t.get('name:en') or EN.get(ur) or EN.get(t.get('name', '')) or (ur if ur.isascii() else ''); x, z = (lo - LON0) * M_LON, -(la - LAT0) * M_LAT
        if not en: miss.add(ur); continue
        en = en.replace(' Metro Station', '').replace(' Station', '') if en != 'Railway Station' else en
        en = FIX.get(en, en); ur = ur.replace(chr(0x200e), '')
        if abs(x) > 11872 or abs(z) > 10533 or (k, en) in S: continue
        S[(k, en)] = [round(x, 1), round(z, 1), en, ur if not ur.isascii() else '', k, int(k == 'orange' and en in UNDER)]
json.dump(sorted(S.values(), key=lambda q: (q[4], q[0])), open(f'{out}/stations.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(S), 'stations', {k: sum(1 for q in S if q[0] == k) for k in ('orange', 'bus', 'rail')}, 'unnamed:', miss)
for q in sorted(S.values(), key=lambda q: (q[4], q[0])): print(q)
