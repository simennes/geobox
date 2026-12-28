import type { Difficulty, MapRegionId } from '../../shared/types';
import { COUNTRIES, type Country } from './countries';

export interface MapPlace {
  label: string;
  latlng: [number, number];
  /** Pins this close count as spot on, e.g. anywhere inside a city or on an island. */
  radiusKm: number;
  /** Replaces the default "Where is <label>?". */
  question?: string;
  level?: Difficulty;
}

/** Lines are "label|lat|lng", optionally followed by a question and an "r=km" radius that overrides the default. */
function parsePlaces(defaultRadiusKm: number, text: string): MapPlace[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [label, lat, lng, ...rest] = line.split('|').map((s) => s.trim());
      const radius = rest.find((field) => field.startsWith('r='));
      const question = rest.find((field) => !field.startsWith('r='));
      return { label, latlng: [Number(lat), Number(lng)], radiusKm: radius ? Number(radius.slice(2)) : defaultRadiusKm, ...(question ? { question } : {}) };
    });
}

export const NORWEGIAN_PLACES = parsePlaces(3, `
Oslo|59.913|10.752|r=10
Bergen|60.392|5.324|r=7
Trondheim|63.430|10.395|r=6
Stavanger|58.970|5.733|r=6
Tromsø|69.649|18.956|r=5
Kristiansand|58.146|7.996
Bodø|67.280|14.405
Ålesund|62.472|6.150
Lillehammer|61.115|10.466
Hammerfest|70.663|23.682
Kirkenes|69.727|30.045
Alta|69.969|23.272
Narvik|68.438|17.427
Molde|62.737|7.160
Hamar|60.795|11.068
Drammen|59.744|10.204
Fredrikstad|59.218|10.930
Haugesund|59.414|5.268
Arendal|58.461|8.772
Skien|59.210|9.609
Harstad|68.799|16.541
Mo i Rana|66.313|14.142
Steinkjer|64.015|11.495
Røros|62.574|11.384
Geiranger|62.101|7.206
Flåm|60.863|7.114
Nordkapp|71.170|25.783|r=2
Svolvær|68.234|14.568
Kautokeino|69.012|23.041
Vadsø|70.074|29.749
Førde|61.452|5.857
Gjøvik|60.795|10.692
Kongsberg|59.669|9.650
Lindesnes lighthouse|57.982|7.047|r=1
Preikestolen|58.986|6.190|r=1
Galdhøpiggen|61.636|8.312|r=2
Trolltunga|60.124|6.740|r=1
Namsos|64.467|11.495
`);

export const WORLD_LANDMARKS = parsePlaces(1, `
Eiffel Tower|48.858|2.294
Statue of Liberty|40.689|-74.045
Colosseum|41.890|12.492
Taj Mahal|27.175|78.042
Machu Picchu|-13.163|-72.545
Pyramids of Giza|29.979|31.134|r=2
Sydney Opera House|-33.857|151.215
Christ the Redeemer|-22.952|-43.211
Petra|30.329|35.444|r=2
Angkor Wat|13.412|103.867|r=2
Chichén Itzá|20.684|-88.568
Mount Everest|27.988|86.925|r=5
Big Ben|51.501|-0.125
Golden Gate Bridge|37.820|-122.479
Mount Fuji|35.361|138.727|r=8
Acropolis|37.972|23.726
Niagara Falls|43.083|-79.074|r=2
Victoria Falls|-17.925|25.857|r=2
Kilimanjaro|-3.068|37.356|r=20
Grand Canyon|36.107|-112.113|r=100
Stonehenge|51.179|-1.826
Leaning Tower of Pisa|43.723|10.397
Uluru|-25.345|131.036|r=3
Hagia Sophia|41.009|28.980
Burj Khalifa|25.197|55.274
Forbidden City|39.916|116.397
Iguazu Falls|-25.695|-54.437|r=2
Table Mountain|-33.963|18.403|r=3
Matterhorn|45.976|7.658|r=3
Easter Island|-27.125|-109.350|r=12
Sagrada Família|41.404|2.174
Red Square|55.754|37.620
Neuschwanstein Castle|47.557|10.749
Mont-Saint-Michel|48.636|-1.511
The Alhambra|37.178|-3.590
Brandenburg Gate|52.516|13.378
Mount Rushmore|43.879|-103.459
CN Tower|43.643|-79.387
The Kremlin|55.752|37.618
Tower Bridge|51.506|-0.075
Borobudur|-7.608|110.204
The Great Sphinx|29.975|31.138
The Golden Temple in Amritsar|31.620|74.876
Burj Al Arab|25.141|55.185
`);

export const WORLD_CITIES = parsePlaces(15, `
Tokyo|35.690|139.692|r=40
New York|40.713|-74.006|r=25
London|51.507|-0.128|r=20
Rio de Janeiro|-22.907|-43.173|r=20
Cairo|30.044|31.236|r=20
Mumbai|19.076|72.878|r=20
Sydney|-33.869|151.209|r=25
Buenos Aires|-34.604|-58.382|r=20
Istanbul|41.008|28.978|r=25
Los Angeles|34.052|-118.244|r=35
Cape Town|-33.925|18.424
Bangkok|13.756|100.502|r=20
Mexico City|19.433|-99.133|r=25
Singapore|1.352|103.820|r=20
Dubai|25.205|55.271|r=25
Lagos|6.524|3.379|r=20
Moscow|55.756|37.617|r=20
Shanghai|31.230|121.474|r=30
Hong Kong|22.320|114.170
Toronto|43.653|-79.383|r=20
Nairobi|-1.286|36.817|r=12
Reykjavík|64.147|-21.942|r=8
Anchorage|61.218|-149.900|r=10
Honolulu|21.307|-157.858|r=8
Lima|-12.046|-77.043
Jakarta|-6.208|106.846|r=20
Seoul|37.566|126.978|r=20
Tehran|35.689|51.389|r=20
Auckland|-36.849|174.763
Santiago|-33.449|-70.669
Paris|48.857|2.352|r=15
Berlin|52.520|13.405|r=20
Rome|41.893|12.483
Madrid|40.417|-3.703
Beijing|39.907|116.397|r=35
New Delhi|28.614|77.209|r=25
Johannesburg|-26.204|28.046|r=20
Vancouver|49.261|-123.114
São Paulo|-23.550|-46.633|r=30
Kinshasa|-4.322|15.312
Casablanca|33.533|-7.583
Karachi|24.860|67.010|r=25
`);

export const US_CITIES = parsePlaces(12, `
New York|40.713|-74.006|r=25
Los Angeles|34.052|-118.244|r=35
Chicago|41.878|-87.630|r=20
Houston|29.760|-95.370|r=25
Miami|25.762|-80.192
Seattle|47.606|-122.332
Las Vegas|36.170|-115.140
San Francisco|37.775|-122.419
Boston|42.360|-71.059
Denver|39.739|-104.990
New Orleans|29.951|-90.072
Washington, D.C.|38.907|-77.037
Atlanta|33.749|-84.388
Dallas|32.777|-96.797|r=20
Phoenix|33.448|-112.074|r=20
Detroit|42.331|-83.046
Nashville|36.163|-86.781
Philadelphia|39.953|-75.165
Salt Lake City|40.761|-111.891
Minneapolis|44.978|-93.265
Orlando|28.538|-81.379
San Diego|32.716|-117.161
Portland, Oregon|45.515|-122.679
Austin|30.267|-97.743
Memphis|35.149|-90.049
Baltimore|39.289|-76.615
Pittsburgh|40.440|-79.976
San Antonio|29.425|-98.494
St. Louis|38.627|-90.198
Kansas City|39.100|-94.578
Milwaukee|43.050|-87.950
Cleveland|41.499|-81.695
Indianapolis|39.769|-86.158
Sacramento|38.581|-121.494
Charlotte|35.227|-80.843
`);

export const MOUNTAINS = parsePlaces(5, `
Mount Everest|27.988|86.925
K2|35.881|76.513
Kilimanjaro|-3.068|37.356|r=20
Mont Blanc|45.833|6.865
Matterhorn|45.976|7.658|r=3
Aconcagua|-32.653|-70.011
Denali|63.069|-151.007
Mount Fuji|35.361|138.727|r=8
Mount Elbrus|43.355|42.439
Mount Kenya|-0.152|37.309
Mount Kosciuszko|-36.456|148.263
Mount Etna|37.751|14.994|r=10
Mount Vesuvius|40.821|14.426|r=3
Table Mountain|-33.963|18.403|r=3
Galdhøpiggen|61.636|8.312|r=2
Mount Olympus|40.086|22.359
Mount Ararat|39.702|44.298|r=8
Mount Sinai|28.539|33.975|r=2
Chimborazo|-1.469|-78.817
Mount Rainier|46.853|-121.760
Mauna Kea|19.821|-155.468|r=10
Annapurna|28.596|83.820
Mount Logan|60.567|-140.405|r=10
Mount Cook|-43.595|170.142
Mont Ventoux|44.174|5.279
Popocatépetl|19.022|-98.628
Ben Nevis|56.797|-5.004|r=3
Kebnekaise|67.904|18.528
Mount Kinabalu|6.075|116.559
Mount St. Helens|46.191|-122.194
Zugspitze|47.421|10.985|r=3
Mount Teide|28.273|-16.639|r=8
`);

export const LAKES_AND_WATERFALLS = parsePlaces(2, `
Lake Victoria|-1.000|33.000|r=150
Lake Baikal|53.500|108.000|r=120
Lake Titicaca|-15.900|-69.300|r=50
Lake Superior|47.700|-87.500|r=150
The Caspian Sea|42.000|50.500|r=300
The Dead Sea|31.500|35.500|r=20
Lake Geneva|46.450|6.550|r=20
Lake Tanganyika|-6.000|29.500|r=120
Lake Malawi|-12.000|34.500|r=100
Great Salt Lake|41.100|-112.500|r=30
Lake Ladoga|61.000|31.500|r=60
Lake Vänern|58.900|13.200|r=40
Mjøsa|60.900|10.700|r=25
Lake Como|46.000|9.270|r=10
Loch Ness|57.300|-4.450|r=10
Lake Balaton|46.830|17.730|r=20
Angel Falls|5.967|-62.536
Victoria Falls|-17.925|25.857
Niagara Falls|43.083|-79.074
Iguazu Falls|-25.695|-54.437
Lake Michigan|44.000|-87.000|r=150
Lake Erie|42.200|-81.200|r=100
Lake Chad|13.099|14.533|r=50
The Aral Sea|45.000|60.000|r=150
Lake Turkana|3.583|36.117|r=60
Lake Garda|45.633|10.667|r=15
The Plitvice Lakes|44.881|15.616|r=5
Kaieteur Falls|5.175|-59.480
Yosemite Falls|37.757|-119.597|r=3
Lake Nicaragua|11.617|-85.350|r=40
Great Bear Lake|65.834|-120.752|r=80
`);

export const ISLANDS = parsePlaces(20, `
Greenland|72.000|-40.000|r=900
Madagascar|-19.000|46.900|r=400
Borneo|0.900|114.000|r=500
Sicily|37.600|14.100|r=80
Tasmania|-42.000|146.600|r=130
Hawaii (Big Island)|19.600|-155.500|r=60
Bali|-8.340|115.090|r=50
Crete|35.240|24.900|r=60
Svalbard|78.500|16.000|r=200
The Galápagos Islands|-0.800|-91.100|r=100
Sri Lanka|7.870|80.770|r=120
Cuba|21.500|-79.500|r=300
Corsica|42.040|9.010|r=50
Sardinia|40.120|9.010|r=70
Zanzibar|-6.130|39.300|r=30
The Faroe Islands|62.000|-6.900|r=40
Lofoten|68.200|14.000|r=60
Easter Island|-27.125|-109.350|r=12
Tenerife|28.290|-16.630|r=30
Mallorca|39.600|2.950|r=40
Newfoundland|48.900|-55.900|r=200
Sakhalin|50.700|142.900|r=150
Bora Bora|-16.500|-151.740|r=5
Iceland|65.000|-18.000|r=180
Cyprus|35.000|33.000|r=70
Mauritius|-20.200|57.500|r=30
Jamaica|18.180|-77.400|r=70
Taiwan|23.800|121.000|r=130
Malta|35.900|14.450
Santorini|36.415|25.433|r=10
Phuket|7.950|98.350|r=25
The Falkland Islands|-51.730|-59.220|r=110
Barbados|13.170|-59.553
Gotland|57.500|18.500|r=50
`);

export const NORWEGIAN_TOWNS = parsePlaces(2, `
Lillesand|58.249|8.377
Mandal|58.029|7.461
Egersund|58.451|6.002
Flekkefjord|58.297|6.663
Sandnes|58.852|5.736
Leirvik|59.779|5.500
Voss|60.628|6.417
Sogndal|61.229|7.100
Florø|61.600|5.032
Måløy|61.935|5.113
Kristiansund|63.110|7.728
Oppdal|62.594|9.691
Levanger|63.746|11.300
Mosjøen|65.837|13.191
Sandnessjøen|66.021|12.630
Fauske|67.259|15.392
Sortland|68.696|15.413
Finnsnes|69.229|17.981
Honningsvåg|70.982|25.970
Vardø|70.370|31.110
Lakselv|70.051|24.971
Elverum|60.881|11.564
Kongsvinger|60.190|11.998
Halden|59.123|11.387
Moss|59.434|10.658
Tønsberg|59.267|10.408
Sandefjord|59.131|10.216
Larvik|59.054|10.027
Notodden|59.559|9.258
Rjukan|59.879|8.594
Geilo|60.534|8.207
Otta|61.772|9.539
Tynset|62.277|10.782
Brønnøysund|65.474|12.212
`);

export const NORWEGIAN_LANDMARKS = parsePlaces(1, `
Preikestolen|58.986|6.190
Trolltunga|60.124|6.740
Kjeragbolten|59.034|6.578
The Atlantic Ocean Road|63.017|7.354|r=4
Trollstigen|62.457|7.668|r=2
Geirangerfjord|62.105|7.094|r=8
Nidaros Cathedral|63.427|10.397
Bryggen|60.397|5.324
Holmenkollen|59.964|10.668
Vigeland Park|59.927|10.700
Nordkapp|71.170|25.783|r=2
Lindesnes lighthouse|57.982|7.047
Urnes Stave Church|61.298|7.322
Borgund Stave Church|61.047|7.812
Heddal Stave Church|59.579|9.177
Røros|62.574|11.384|r=2
Vøringsfossen|60.427|7.249
Briksdalsbreen|61.663|6.861|r=2
Saltstraumen|67.234|14.618
Reinebringen|67.932|13.088
Torghatten|65.398|12.090|r=2
Fløibanen|60.396|5.328
Akershus Fortress|59.907|10.736
The Arctic Cathedral|69.648|18.987
Ulriken|60.377|5.387
`);

export const NORWEGIAN_ISLANDS = parsePlaces(8, `
Hinnøya|68.55|15.90|r=40
Senja|69.30|17.40|r=30
Sørøya|70.60|22.40|r=15
Magerøya|71.03|25.75|r=12
Kvaløya|69.70|18.50|r=15
Ringvassøya|69.92|19.20|r=12
Andøya|69.10|15.85|r=15
Langøya|68.75|14.85|r=15
Austvågøya|68.30|14.55|r=15
Vestvågøya|68.17|13.75|r=12
Moskenesøya|67.95|13.00|r=10
Hitra|63.55|8.80|r=12
Frøya|63.72|8.70
Smøla|63.40|8.00|r=10
Stord|59.80|5.45
Karmøy|59.25|5.25|r=10
Sotra|60.30|5.10
Osterøy|60.53|5.53|r=10
Bømlo|59.73|5.20
Nøtterøy|59.20|10.42|r=4
Vega|65.67|11.95|r=6
Træna|66.50|12.10|r=2
`);

export const NORWEGIAN_LAKES = parsePlaces(10, `
Mjøsa|60.75|10.95|r=30
Femunden|62.20|11.88|r=20
Tyrifjorden|60.00|10.20
Randsfjorden|60.50|10.40|r=20
Hornindalsvatnet|61.95|6.40|r=8
Tinnsjå|59.85|8.90|r=12
Snåsavatnet|64.15|11.75|r=15
Selbusjøen|63.22|10.95|r=8
Øyeren|59.85|11.20
Gjende|61.48|8.75|r=8
Bandak|59.40|8.20
Limingen|64.80|13.60
Altevatnet|68.50|19.40|r=15
Røssvatnet|65.80|14.00|r=12
Byglandsfjorden|58.80|7.80|r=12
Lundevatnet|58.40|6.60
`);

export const NORWEGIAN_FJORDS = parsePlaces(20, `
Sognefjorden|61.10|6.40|r=60
Hardangerfjorden|60.20|6.00|r=40
Geirangerfjorden|62.11|7.10|r=8
Nærøyfjorden|60.88|6.85|r=8
Lysefjorden|59.00|6.35|r=15
Oslofjorden|59.55|10.60|r=30
Trondheimsfjorden|63.60|10.60|r=40
Nordfjord|61.90|6.00|r=30
Storfjorden|62.35|6.60|r=25
Romsdalsfjorden|62.60|7.20|r=15
Boknafjorden|59.20|5.70
Porsangerfjorden|70.50|25.40|r=40
Varangerfjorden|70.00|29.50|r=40
Lyngenfjorden|69.60|20.20|r=30
Ofotfjorden|68.42|16.90|r=25
Vestfjorden|68.00|14.50|r=50
Tanafjorden|70.65|28.20|r=25
Altafjorden|70.10|23.10
Malangen|69.45|18.60|r=15
Sunndalsfjorden|62.75|8.35|r=15
`);

export const SPORTS_VENUES = parsePlaces(1, `
Wembley Stadium|51.556|-0.280
Camp Nou|41.381|2.123
Santiago Bernabéu|40.453|-3.688
Maracanã|-22.912|-43.230
Old Trafford|53.463|-2.291
Anfield|53.431|-2.961
San Siro|45.478|9.124
Allianz Arena|48.219|11.625
Ullevaal Stadion|59.949|10.734
Wimbledon|51.434|-0.214
Augusta National Golf Club|33.503|-82.022
Madison Square Garden|40.751|-73.993
Melbourne Cricket Ground|-37.820|144.983
The Monaco Grand Prix circuit|43.735|7.421
Lusail Stadium, the 2022 World Cup final|25.421|51.490
Estadio Azteca|19.303|-99.150
The Bird's Nest, Beijing's Olympic stadium|39.993|116.396
Stade de France|48.924|2.360
Silverstone|52.073|-1.014
Indianapolis Motor Speedway|39.795|-86.235
The Old Course at St Andrews|56.343|-2.803
Fenway Park|42.346|-71.098
Yankee Stadium|40.829|-73.926
Signal Iduna Park|51.492|7.452
River Plate's Estadio Monumental|-34.545|-58.450
Roland Garros|48.847|2.246
Ascot Racecourse|51.416|-0.677
The Le Mans 24 Hours circuit|47.933|0.233|r=5
Croke Park|53.361|-6.251
The Rose Bowl|34.161|-118.168
`);

export const HISTORIC_EVENTS = parsePlaces(3, `
Battle of Waterloo|50.680|4.412|Where was the Battle of Waterloo fought?
Berlin Wall|52.516|13.377|Where did the Wall fall in 1989?|r=5
Titanic|41.726|-49.948|Where did the Titanic sink?|r=30
Chernobyl|51.389|30.099|Where did the Chernobyl disaster happen?|r=5
Omaha Beach|49.370|-0.870|Where did the D-Day landings take place?|r=8
Sarajevo|43.858|18.428|Where was Archduke Franz Ferdinand shot in 1914?
Hiroshima|34.395|132.454|Where was the first atomic bomb used in war?|r=5
Eidsvoll|60.330|11.258|Where was the Norwegian constitution signed in 1814?
Stiklestad|63.796|11.561|Where did Olav Haraldsson fall in battle in 1030?
Kitty Hawk|36.019|-75.668|Where did the Wright brothers first fly?
Woodstock|41.701|-74.880|Where was the Woodstock festival held in 1969?
Battle of Hastings|50.912|0.487|Where was the Battle of Hastings fought in 1066?
Pompeii|40.751|14.487|Which town did Vesuvius bury in 79 AD?|r=2
Gettysburg|39.811|-77.226|Where was the Battle of Gettysburg fought?|r=5
Krakatoa|-6.102|105.423|Where did Krakatoa erupt in 1883?|r=5
Versailles|48.805|2.120|Where was the treaty that ended World War I signed?|r=2
Cape Canaveral|28.608|-80.604|Where did Apollo 11 launch from?|r=10
Dealey Plaza|32.779|-96.809|Where was John F. Kennedy shot?|r=5
Robben Island|-33.805|18.370|Where was Nelson Mandela imprisoned for 18 years?|r=5
Pearl Harbor|21.368|-157.977|Where did Japan attack the US fleet in 1941?|r=10
Tiananmen Square|39.903|116.392|Where did Mao proclaim the People's Republic of China?|r=5
Runnymede|51.444|-0.565|Where did King John seal Magna Carta?|r=5
Plymouth Rock|41.958|-70.668|Where did the Mayflower pilgrims settle?|r=10
Gallipoli|40.350|26.450|Where did Allied troops land in Turkey in 1915?|r=20
`);

/** Countries drawn and tappable on each regional map. */
export function listRegionCountries(region: MapRegionId): Country[] {
  const onMap = COUNTRIES.filter((c) => c.onMap);
  switch (region) {
    case 'europe':
      return onMap.filter((c) => c.continent === 'Europe');
    case 'africa':
      return onMap.filter((c) => c.continent === 'Africa');
    case 'asia':
      return onMap.filter((c) => c.continent === 'Asia');
    case 'americas':
      return onMap.filter((c) => c.continent === 'North America' || c.continent === 'South America');
    case 'world':
      return onMap;
    default:
      return [];
  }
}
