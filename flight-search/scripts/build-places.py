"""Builds data/places.tsv.gz, the cities, towns and areas that hotel search suggests.

Place data is from GeoNames (https://www.geonames.org), licensed CC BY 4.0. To refresh it, get the
geonamescache package from PyPI and the cities.json package from npm, unpack them, and run:

    python3 scripts/build-places.py <geonamescache>/data <cities.json>/admin1.json

Each line is: name, region (only where it is needed to tell places apart), country, other names
separated by "|", and a score for how well known it is. The best known come first. An area below
is written the same way: its name, then any other names after "|". A name that starts with "=" is
one we chose, which counts as much as the main name.
"""
import gzip
import json
import math
import re
import sys
import unicodedata
from collections import defaultdict

data_dir, admin1_file = sys.argv[1:]
MIN_PEOPLE = 1_000
MIN_PEOPLE_FOR_OTHER_NAMES = 50_000
SAME_PLACE_KM = 30
REGION_ALWAYS = {'US', 'CA', 'AU'}

# GeoNames' main name isn't what most English speakers call these.
RENAME = {
    ('New York City', 'US'): 'New York', ('Washington', 'US', 'DC'): 'Washington, D.C.',
    ('Köln', 'DE'): 'Cologne', ('Frankfurt am Main', 'DE'): 'Frankfurt',
    ('Sevilla', 'ES'): 'Seville', ('Gasteiz / Vitoria', 'ES'): 'Vitoria-Gasteiz', ('Luzern', 'CH'): 'Lucerne',
    ('Donostia / San Sebastián', 'ES'): 'San Sebastián', ('Madinah', 'SA'): 'Medina', ('Makkah', 'SA'): 'Mecca', ('Halle (Saale)', 'DE'): 'Halle', ('Nara-shi', 'JP'): 'Nara',
    ('Brugge', 'BE'): 'Bruges', ('Gent', 'BE'): 'Ghent', ('Irákleion', 'GR'): 'Heraklion', ('Århus', 'DK'): 'Aarhus',
    ('Santiago de Querétaro', 'MX'): 'Querétaro', ('León de los Aldama', 'MX'): 'León', ('Acapulco de Juárez', 'MX'): 'Acapulco',
}
EXTRA_NAMES = {
    ('New York City', 'US'): ['nyc', 'ny'], ('San Francisco', 'US'): ['sf'], ('Los Angeles', 'US'): ['la'],
    ('Washington', 'US', 'DC'): ['dc', 'washington dc'], ('Saint Petersburg', 'RU'): ['petersburg'],
    ('Carmel-by-the-Sea', 'US'): ['carmel'],
    'GB': ['uk', 'great britain', 'britain'], 'US': ['us', 'usa', 'america'], 'AE': ['uae', 'emirates'], 'NL': ['holland'],
    'KR': ['korea'], 'CZ': ['czechia'], 'TR': ['turkiye'], 'BL': ['st barts', 'saint barts'], 'SX': ['saint maarten', 'saint martin'],
    'TT': ['trinidad', 'tobago'], 'AG': ['antigua', 'barbuda'],
}
# Far better known to travelers than their size suggests.
WELL_KNOWN = {
    ('Queenstown', 'NZ'), ('Vail', 'US', 'CO'), ('Breckenridge', 'US', 'CO'), ('Interlaken', 'CH'), ('Toledo', 'ES'),
    ('Valencia', 'ES'), ('Salamanca', 'ES', '55'), ('Córdoba', 'ES'), ('Cádiz', 'ES'), ('Granada', 'ES'), ('Santa Fe', 'US', 'NM'),
    ('Santa Cruz', 'US', 'CA'), ('Bethlehem', 'PS'), ('Delphi', 'GR'), ('Delfoí', 'GR'), ('Killarney', 'IE'),
    ('Saint Andrews', 'GB'), ('St Andrews', 'GB'), ('Amalfi', 'IT'), ('Carmel-by-the-Sea', 'US', 'CA'), ('Samaná', 'DO'),
    ('Sa Pa', 'VN'), ('Nara-shi', 'JP'), ('Donostia / San Sebastián', 'ES'), ('Newport', 'US', 'RI'), ('Pau', 'FR'), ('Ulm', 'DE'),
    ('Pai', 'TH'), ('Leh', 'IN'), ('Kos', 'GR'), ('Fes', 'MA'), ('Huế', 'VN'), ('Merida', 'MX'), ('Mérida', 'MX'), ('Victoria', 'CA', 'BC'),
    ('Victoria', 'CA', '02'), ('Pompei', 'IT'), ('Chiang Mai', 'TH'), ('Las Vegas', 'US', 'NV'), ('Sorrento', 'IT'), ('Como', 'IT'),
    ('Bled', 'SI'), ('Kotor', 'ME'), ('Charleston', 'US', 'SC'), ('Savannah', 'US', 'GA'), ('Cairns', 'AU'), ('Luxor', 'EG'),
    ('Orlando', 'US', 'FL'), ('Miami', 'US', 'FL'), ('Marrakesh', 'MA'), ('Portofino', 'IT'),
    ('Park City', 'US', 'UT'), ('Split', 'HR'), ('Dubrovnik', 'HR'), ('Hội An', 'VN'), ('Hamilton', 'BM'), ('York', 'GB'), ('Bath', 'GB'), ('Cork', 'IE'), ('Galway', 'IE'),
}
COUNTRY_NAMES = {'NL': 'Netherlands', 'CZ': 'Czech Republic'}

# Islands, parks and coasts people search for by name. GeoNames lists towns only. These, like the
# countries and states, are added first, so they replace a town with the same name and country.
US_AREAS = {
    'Hawaii': ['Maui', 'Oahu', 'Kauai', 'Big Island', 'Waikiki', 'Molokai', 'Lanai'],
    'California': ['Napa Valley', 'Big Sur', 'Yosemite National Park', 'Joshua Tree National Park', 'Orange County', 'Lake Tahoe', 'Disneyland'],
    'Florida': ['Florida Keys', 'South Beach', 'Sanibel Island', 'Amelia Island', 'Walt Disney World'],
    'Massachusetts': ['Cape Cod', "Martha's Vineyard", 'Nantucket'],
    'New York': ['The Hamptons', 'Catskills', 'Finger Lakes', 'Times Square'],
    'Nevada': ['Las Vegas Strip'], 'North Carolina': ['Outer Banks'], 'South Carolina': ['Hilton Head Island|hilton head'], 'Pennsylvania': ['Poconos'],
    'New Jersey': ['Jersey Shore'], 'Tennessee': ['Great Smoky Mountains'], 'Arizona': ['Grand Canyon', 'Monument Valley'],
    'Alaska': ['Denali National Park|denali'], 'Utah': ['Zion National Park|zion', 'Bryce Canyon'], 'Wyoming': ['Yellowstone National Park', 'Jackson Hole'],
    'Montana': ['Glacier National Park'], 'Maine': ['Acadia National Park'], 'Michigan': ['Mackinac Island'],
}
AREAS = {
    'Greece': ['Santorini', 'Oia', 'Mykonos', 'Crete', 'Corfu', 'Rhodes', 'Zakynthos', 'Kefalonia', 'Paros', 'Naxos', 'Milos', 'Kos', 'Hydra', 'Meteora', 'Delphi'],
    'Italy': ['Amalfi Coast', 'Cinque Terre', 'Tuscany', 'Lake Como', 'Lake Garda', 'Sicily', 'Sardinia', 'Dolomites', 'Puglia', 'Elba', 'Portofino', 'Pompeii|pompei'],
    'Spain': ['Ibiza', 'Mallorca|majorca', 'Menorca|minorca', 'Formentera', 'Tenerife', 'Gran Canaria', 'Lanzarote', 'Fuerteventura', 'Costa del Sol', 'Costa Brava', 'Canary Islands'],
    'Portugal': ['Algarve', 'Madeira', 'Azores', 'Douro Valley'],
    'France': ['French Riviera', 'Provence', 'Corsica', 'Normandy', 'Loire Valley', 'Mont-Saint-Michel'],
    'United Kingdom': ['Cotswolds', 'Lake District', 'Isle of Skye', 'Cornwall', 'Isle of Wight', 'Scottish Highlands', 'England', 'Scotland', 'Wales', 'Northern Ireland'],
    'Ireland': ['Ring of Kerry', 'Connemara'], 'Austria': ['Hallstatt', 'Tyrol'], 'Germany': ['Black Forest', 'Bavaria'],
    'Norway': ['Lofoten', 'Svalbard'], 'Finland': ['Lapland'], 'Iceland': ['Blue Lagoon', 'Golden Circle'],
    'Croatia': ['Istria', 'Brač', 'Korčula'], 'Turkey': ['Cappadocia'],
    'Indonesia': ['Bali', 'Lombok', 'Gili Islands', 'Nusa Penida', 'Komodo', 'Seminyak', 'Canggu', 'Uluwatu'],
    'Thailand': ['Phi Phi Islands|ko phi phi', 'Ko Samui', 'Ko Lanta', 'Ko Tao', 'Ko Pha Ngan|ko phangan', 'Ko Chang', 'Ko Lipe', 'Khao Lak', 'Railay Beach'],
    'Philippines': ['Boracay', 'Palawan', 'Siargao'], 'Malaysia': ['Langkawi', 'Penang', 'Borneo', 'Cameron Highlands'], 'Vietnam': ['Ha Long Bay|halong bay', 'Phu Quoc', 'Sa Pa|sapa'],
    'Japan': ['Okinawa', 'Hokkaido', 'Mount Fuji'], 'South Korea': ['Jeju Island'], 'India': ['Goa', 'Kerala', 'Andaman Islands'],
    'Jordan': ['Petra', 'Wadi Rum', 'Dead Sea'], 'Israel': ['Dead Sea'], 'Myanmar': ['Bagan'], 'Slovenia': ['Lake Bled'],
    'Cook Islands': ['Rarotonga'], 'French Polynesia': ['Bora Bora', 'Moorea', 'Tahiti'], 'Tanzania': ['Zanzibar', 'Serengeti'], 'Kenya': ['Maasai Mara'],
    'South Africa': ['Kruger National Park', 'Garden Route'], 'Mexico': ['Riviera Maya', 'Los Cabos', 'Isla Holbox', 'Yucatán'],
    'Belize': ['Ambergris Caye', 'Caye Caulker'], 'Honduras': ['Roatán'], 'Costa Rica': ['Guanacaste', 'Manuel Antonio'], 'Panama': ['Bocas del Toro'],
    'Turks and Caicos Islands': ['Providenciales'], 'Cayman Islands': ['Grand Cayman'], 'Bahamas': ['Paradise Island', 'Exuma'],
    'U.S. Virgin Islands': ['St. Thomas', 'St. John', 'St. Croix'], 'Puerto Rico': ['Vieques', 'Culebra'],
    'Ecuador': ['Galápagos Islands'], 'Peru': ['Machu Picchu', 'Sacred Valley'], 'Chile': ['Patagonia', 'Easter Island'],
    'New Zealand': ['Milford Sound', 'Bay of Islands', 'Waiheke Island'],
}
CANADA_AND_AUSTRALIA_AREAS = {
    ('Alberta', 'Canada'): ['Lake Louise'], ('British Columbia', 'Canada'): ['Vancouver Island'], ('Quebec', 'Canada'): ['Mont-Tremblant'],
    ('Nova Scotia', 'Canada'): ['Cape Breton Island'], ('', 'Canada'): ['Prince Edward Island'],
    ('Queensland', 'Australia'): ['Great Barrier Reef', 'Whitsunday Islands', 'Hamilton Island'], ('', 'Australia'): ['Tasmania'],
    ('South Australia', 'Australia'): ['Kangaroo Island'], ('Northern Territory', 'Australia'): ['Uluru|ayers rock'],
}
# Scores are people times fame, where a big city has around 1000 for fame.
AREA_RANK = 30_000_000
COUNTRY_RANK = 300_000_000


def plain(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text) if not unicodedata.combining(c)).lower().replace('koh ', 'ko ')


countries = json.load(open(f'{data_dir}/countries.json'))
country_name = {code: COUNTRY_NAMES.get(code, c['name']) for code, c in countries.items()}
region_name = {r['code']: r['name'] for r in json.load(open(admin1_file))}
region_name.update({f'US.{s["code"]}': s['name'] for s in json.load(open(f'{data_dir}/us_states.json')).values()})

rows = []  # (score, name, region, country, other names)
seen = set()


def add(rank, name, region, country, others=()):
    key = plain(f'{name}, {region}, {country}')
    if key not in seen:
        seen.add(key)
        rows.append((round(10 * math.log10(rank)), name, region, country, '|'.join(others)))


def chosen(names):
    return [f'={name}' for name in names]


def split_area(text, region, country):
    name, *others = text.split('|')
    return name, region, country, chosen(others)


for code, name in country_name.items():
    if countries[code]['population'] > 0:
        add(COUNTRY_RANK, name, '', '', chosen(EXTRA_NAMES.get(code, [])))
for state in json.load(open(f'{data_dir}/us_states.json')).values():
    # Someone typing these two nearly always means the city.
    if state['name'] not in ('New York', 'Washington', 'District of Columbia'):
        add(COUNTRY_RANK, state['name'], '', 'United States')
for region, names in US_AREAS.items():
    for name in names:
        add(AREA_RANK, *split_area(name, region, 'United States'))
known_countries = set(country_name.values())
for country, names in AREAS.items():
    assert country in known_countries, country
    for name in names:
        add(AREA_RANK, *split_area(name, '', country))
for (region, country), names in CANADA_AND_AUSTRALIA_AREAS.items():
    for name in names:
        add(AREA_RANK, *split_area(name, region, country))


# City districts have names like "Zürich (Kreis 11)", "Sector 3" and "Budapest XI. kerület".
DISTRICT = re.compile(r'[(\d]| / |kerület|^Circoiscrizione')
def score(city):
    # Famous towns have names in many languages, so these say more about fame than size does.
    fame = (1 + len(city['alternatenames'])) ** 1.5
    place = (city['name'], city['countrycode'])
    boost = 30 if place in WELL_KNOWN or (*place, city['admin1code']) in WELL_KNOWN else 1
    return max(city['population'], 1) * fame * boost


cities = sorted(json.load(open(f'{data_dir}/cities1000.json')).values(), key=lambda c: -score(c))
named = defaultdict(list)  # where the places of one name in one country are
for city in cities:
    code, admin, people = city['countrycode'], city['admin1code'], city['population']
    well_known = (original := city['name'], code) in WELL_KNOWN or (original, code, admin) in WELL_KNOWN
    if (people < MIN_PEOPLE and not well_known) or (DISTRICT.search(city['name']) and (city['name'], code) not in RENAME):
        continue
    name = RENAME.get((original, code, admin)) or RENAME.get((original, code)) or original
    country = country_name[code]
    region = region_name.get(f'{code}.{admin}', '')
    spot = (city['latitude'], city['longitude'])
    if any(math.hypot(spot[0] - lat, (spot[1] - lon) * math.cos(math.radians(lat))) * 111 < SAME_PLACE_KM for lat, lon in named[(name, code)]):
        continue
    first = not named[(name, code)]
    named[(name, code)].append(spot)
    if name == country:
        country = region = ''
    elif (first and code not in REGION_ALWAYS) or plain(region) == plain(name) and code not in REGION_ALWAYS or name == 'Washington, D.C.':
        region = ''
    others = chosen(EXTRA_NAMES.get((original, code)) or EXTRA_NAMES.get((original, code, admin), []))
    if people >= MIN_PEOPLE_FOR_OTHER_NAMES or well_known:
        for other in [original, *city['alternatenames']]:
            key = plain(other)
            if re.fullmatch(r"[a-z][a-z .'\-]{3,30}", key) and key != plain(name) and key not in others:
                others.append(key)
    add(score(city), name, region, country, others)


rows.sort(key=lambda row: (-row[0], row[1:]))
text = ''.join('\t'.join([*row[1:], str(row[0])]) + '\n' for row in rows)
with open('data/places.tsv.gz', 'wb') as out:
    out.write(gzip.compress(text.encode(), 9, mtime=0))
print(f'{len(rows)} places, {len(text) // 1024} KB before compression')
