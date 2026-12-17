"""Rebuild the Kazakhstan snapshot from pinned CSVs or a local cache."""
import csv, json, sys, io
from pathlib import Path
from urllib.request import urlopen

gap = 'open-numbers/ddf--gapminder--systema_globalis/ee190605fdec9d1c35c38e18e869a400a5818fe6'
pop = 'datasets/population/e4add90c036201a59e6d31b684386e43568c6600'
rows = []
for key in ('population','life_expectancy_female','urban_population_percent_of_total',
            'internet_users','children_out_of_school_primary','alternative_gdp_per_capita_ppp_wb',
            'roads_paved_percent_of_total_roads','electricity_use_per_person'):
    path = pop+'/data/population.csv' if key=='population' else gap+'/countries-etc-datapoints/ddf--datapoints--'+key+'--by--geo--time.csv'
    url = 'https://raw.githubusercontent.com/'+path
    raw = (Path(sys.argv[1])/key).read_bytes() if len(sys.argv)>1 else urlopen(url).read()
    values = {}
    for row in csv.reader(io.StringIO(raw.decode('utf-8-sig'))):
        if len(row)<3 or row[-3].lower()!='kaz': continue
        year = int(row[-2])
        # WPP female life expectancy switches to projections after 2023.
        if 1991<=year<=(2023 if key=='life_expectancy_female' else 2026):
            assert year not in values
            values[year] = json.loads(row[-1])
    assert len(values)>1
    rows.append(dict(id=key,url=url,version=path.split('/')[2],values=values))
Path('js/series.js').write_text('window.series = '+json.dumps(rows,allow_nan=False)+';\n')
