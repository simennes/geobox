import type { CategoryId, MapRegionId } from '../../shared/types';

export interface WhereWhenEvent {
  label: string;
  latlng: [number, number];
  /** Pins this close count as spot on. */
  radiusKm: number;
  /** Negative years are BC. */
  year: number;
}

export interface WhereWhenTopic {
  id: string;
  title: string;
  category: CategoryId;
  region: MapRegionId;
  events: WhereWhenEvent[];
}

/** Lines are `year|lat|lng|radiusKm|label`. */
function parseEvents(text: string): WhereWhenEvent[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [year, lat, lng, radius, label] = line.split('|').map((s) => s.trim());
      const event = { label, latlng: [Number(lat), Number(lng)] as [number, number], radiusKm: Number(radius), year: Number(year) };
      if (!label || [event.year, ...event.latlng, event.radiusKm].some((n) => !Number.isFinite(n))) throw new Error(`Bad event line: ${line}`);
      return event;
    });
}

export const WHERE_WHEN_TOPICS: WhereWhenTopic[] = [
  {
    id: 'ancient',
    title: 'Ancient world',
    category: 'history',
    region: 'world',
    events: parseEvents(`
-2560|29.979|31.134|5|The Great Pyramid of Giza is completed
-2500|51.179|-1.826|2|The great stones of Stonehenge are raised
-1754|32.536|44.421|10|Hammurabi's law code is written in Babylon
-1323|25.740|32.601|5|Tutankhamun is buried in the Valley of the Kings
-776|37.638|21.630|5|The first recorded Olympic Games are held
-753|41.893|12.483|10|Rome is founded, according to legend
-490|38.118|23.978|8|The Battle of Marathon
-480|38.796|22.537|8|The Battle of Thermopylae
-432|37.972|23.726|3|The Parthenon is completed
-399|37.975|23.722|3|Socrates is sentenced to death
-331|36.500|43.400|30|Alexander the Great defeats Darius at Gaugamela
-323|32.536|44.421|10|Alexander the Great dies
-221|34.330|108.710|50|Qin Shi Huang unifies China and declares himself emperor
-218|45.200|6.900|80|Hannibal crosses the Alps with his elephants
-216|41.306|16.134|5|Hannibal crushes the Romans at Cannae
-146|36.853|10.323|5|Rome destroys Carthage
-55|51.220|1.400|30|Julius Caesar first lands in Britain
-44|41.895|12.474|3|Julius Caesar is assassinated
-31|38.950|20.750|20|Octavian defeats Antony and Cleopatra at Actium
9|52.408|8.129|10|Three Roman legions are wiped out in the Teutoburg Forest
70|31.778|35.235|3|The Romans destroy the Second Temple
79|40.751|14.487|3|Vesuvius buries Pompeii
80|41.890|12.492|2|The Colosseum opens
122|55.000|-2.300|40|Construction of Hadrian's Wall begins
330|41.008|28.978|10|Constantinople becomes the new capital of the Roman Empire
410|41.900|12.500|10|The Visigoths sack Rome
476|44.418|12.203|5|The last Western Roman emperor is deposed
-1274|34.558|36.520|30|Ramses II fights the Hittites at Kadesh
-518|29.935|52.890|10|Darius the Great starts building Persepolis
-507|37.972|23.728|10|Democracy is born in the city-state of Cleisthenes
-280|36.451|28.228|5|A giant bronze statue of the sun god is raised over a harbour
-210|34.385|109.273|10|A clay army is buried with China's first emperor
125|41.899|12.477|3|Hadrian's Pantheon is completed
312|41.936|12.467|5|Constantine wins the Battle of the Milvian Bridge
`),
  },
  {
    id: 'medieval',
    title: 'Middle Ages to 1800',
    category: 'history',
    region: 'world',
    events: parseEvents(`
537|41.008|28.980|2|Hagia Sophia is completed
622|24.467|39.611|10|Muhammad migrates to Medina, year one of the Islamic calendar
793|55.669|-1.801|3|Vikings raid the monastery at Lindisfarne
800|41.902|12.457|2|Charlemagne is crowned emperor
1000|51.596|-55.533|10|Leif Erikson's Vikings build houses in North America
1066|50.912|0.487|5|The Battle of Hastings
1099|31.778|35.235|5|Crusaders capture Jerusalem
1215|51.444|-0.565|3|King John seals Magna Carta
1271|45.437|12.335|5|Marco Polo sets out for China
1325|19.433|-99.133|10|The Aztecs found Tenochtitlan
1347|38.190|15.550|10|The Black Death arrives in Europe by ship
1415|50.463|2.141|5|The Battle of Agincourt
1431|49.443|1.094|3|Joan of Arc is burned at the stake
1453|41.008|28.978|10|The Ottomans capture Constantinople
1455|49.999|8.273|3|Gutenberg prints his Bible
1492|24.060|-74.530|20|Columbus makes landfall in the Americas
1498|11.250|75.780|15|Vasco da Gama reaches India by sea
1498|45.466|9.171|2|Leonardo finishes The Last Supper
1512|41.903|12.454|1|Michelangelo finishes the Sistine Chapel ceiling
1517|51.866|12.643|3|Luther publishes his 95 theses
1519|36.780|-6.350|10|Magellan sets sail to go around the world
1521|19.433|-99.133|10|The Spanish capture the Aztec capital
1532|-7.163|-78.510|10|Pizarro captures the Inca emperor Atahualpa
1588|51.000|2.100|40|The Spanish Armada is defeated off Gravelines
1620|41.958|-70.662|5|The Mayflower pilgrims land
1648|51.962|7.626|3|The Peace of Westphalia ends the Thirty Years' War
1666|51.510|-0.087|5|The Great Fire of London
1683|48.208|16.373|10|The Ottomans are beaten at the gates of Vienna
1703|59.950|30.316|10|Peter the Great founds his new capital
1770|-34.000|151.200|10|James Cook lands at Botany Bay
1773|42.352|-71.051|3|The Boston Tea Party
1776|39.949|-75.150|3|The US Declaration of Independence is signed
1781|37.238|-76.509|5|The British surrender at Yorktown
1789|48.853|2.369|3|The storming of the Bastille
1163|48.853|2.350|2|Construction of Notre-Dame cathedral begins in Paris
1314|56.090|-3.910|8|Robert the Bruce wins the Battle of Bannockburn
1389|42.718|21.085|10|The Battle of Kosovo
1520|59.329|18.069|3|The Stockholm Bloodbath
1571|38.250|21.250|50|The Battle of Lepanto
1682|48.805|2.120|2|Louis XIV moves his court out of Paris
1709|49.589|34.551|10|Peter the Great crushes the Swedes in Ukraine
`),
  },
  {
    id: 'modernHistory',
    title: 'Revolutions and world wars',
    category: 'history',
    region: 'world',
    events: parseEvents(`
1805|36.180|-6.030|30|Nelson wins the Battle of Trafalgar
1805|49.128|16.762|8|Napoleon wins the Battle of Austerlitz
1812|55.750|37.620|10|Napoleon's army enters Moscow
1815|50.680|4.412|5|The Battle of Waterloo
1861|32.752|-79.874|3|The American Civil War begins at Fort Sumter
1863|39.811|-77.226|5|The Battle of Gettysburg
1865|38.897|-77.026|2|Abraham Lincoln is shot at Ford's Theatre
1869|30.600|32.300|40|The Suez Canal opens
1871|48.805|2.120|2|The German Empire is proclaimed in the Hall of Mirrors
1886|40.689|-74.045|1|The Statue of Liberty is dedicated
1889|48.858|2.294|1|The Eiffel Tower opens
1905|59.940|30.310|5|Bloody Sunday sparks revolution in Russia
1912|41.726|-49.948|30|The Titanic sinks
1914|43.858|18.428|3|Archduke Franz Ferdinand is shot
1916|49.980|2.750|25|The Battle of the Somme begins
1917|59.940|30.314|5|The Bolsheviks storm the Winter Palace
1918|49.427|2.906|5|The armistice ending World War I is signed in a railway carriage
1919|48.805|2.120|2|The Treaty of Versailles is signed
1929|40.707|-74.011|2|The Wall Street Crash
1937|43.317|-2.678|3|German planes bomb Guernica
1939|54.407|18.670|5|World War II begins at Westerplatte
1940|51.030|2.370|10|The evacuation of Dunkirk
1941|21.365|-157.950|10|Japan attacks Pearl Harbor
1942|48.700|44.500|20|The Battle of Stalingrad begins
1944|49.370|-0.870|15|The D-Day landings
1945|44.468|34.143|5|Churchill, Roosevelt and Stalin meet at Yalta
1945|34.395|132.454|5|The first atomic bomb used in war is dropped
1804|48.853|2.350|2|Napoleon crowns himself emperor
1853|35.233|139.717|15|American warships arrive to open up Japan
1854|44.500|33.600|10|The Charge of the Light Brigade
1876|45.570|-107.427|10|Custer's last stand at Little Bighorn
1879|-28.352|30.652|10|A Zulu army destroys a British camp at Isandlwana
1915|40.236|26.277|20|Australian and New Zealand troops land at Gallipoli
1945|24.750|141.289|5|US Marines raise the flag on Iwo Jima
`),
  },
  {
    id: 'since1945',
    title: 'Since 1945',
    category: 'history',
    region: 'world',
    events: parseEvents(`
1947|28.656|77.241|5|Nehru raises the flag of independent India
1948|32.077|34.775|5|David Ben-Gurion declares the State of Israel
1949|39.903|116.391|3|Mao proclaims the People's Republic of China
1955|32.377|-86.309|5|Rosa Parks refuses to give up her bus seat
1961|52.516|13.377|5|The Berlin Wall goes up
1963|38.889|-77.050|2|Martin Luther King gives his "I have a dream" speech
1963|32.779|-96.809|2|John F. Kennedy is assassinated
1968|50.080|14.430|10|Soviet tanks crush the Prague Spring
1975|10.777|106.695|10|North Vietnamese tanks roll into the presidential palace
1979|35.689|51.389|10|Ayatollah Khomeini returns from exile
1980|54.360|18.650|5|Shipyard strikes give birth to Solidarity
1986|51.389|30.099|5|The Chernobyl disaster
1989|39.904|116.397|3|Protests fill Tiananmen Square
1989|52.516|13.377|5|The Berlin Wall falls
1990|-33.830|18.960|10|Nelson Mandela walks free from prison
1994|51.000|1.500|30|The Channel Tunnel opens
1997|22.280|114.170|10|Britain hands Hong Kong back to China
2001|40.712|-74.013|2|Planes hit the World Trade Center
2004|42.374|-71.117|3|Facebook is launched from a university dorm
2010|-27.160|-70.500|10|33 trapped miners are rescued
2011|37.421|141.033|5|The Fukushima nuclear disaster
2019|48.853|2.350|1|Notre-Dame catches fire
2020|30.590|114.310|20|The new coronavirus is first identified
1956|47.507|19.046|10|Hungarians rise up against Soviet rule
1962|23.137|-82.359|400|Soviet missiles trigger a nuclear showdown
1973|-33.443|-70.654|10|A military coup bombs the presidential palace
1991|52.750|23.950|40|Three leaders sign the agreement that dissolves the Soviet Union
1993|38.898|-77.036|3|Rabin and Arafat shake hands after the Oslo Accords
1994|-25.740|28.212|5|Nelson Mandela is sworn in as president
2011|30.044|31.236|5|Mass protests force President Mubarak to resign
`),
  },
  {
    id: 'discovery',
    title: 'Science and exploration',
    category: 'science',
    region: 'world',
    events: parseEvents(`
1609|45.406|11.877|5|Galileo turns his telescope to the sky
1752|39.950|-75.160|5|Benjamin Franklin flies his kite in a storm
1796|51.690|-2.460|5|Edward Jenner gives the first vaccination
1831|50.370|-4.140|5|Darwin sets sail on the Beagle
1835|-0.900|-89.600|100|Darwin reaches the Galápagos
1876|42.360|-71.060|5|Bell makes the first telephone call
1879|40.566|-74.335|3|Edison demonstrates his light bulb
1895|49.790|9.940|3|Röntgen discovers X-rays
1898|48.840|2.340|5|Marie and Pierre Curie discover radium
1903|36.019|-75.668|3|The Wright brothers make the first powered flight
1909|51.130|1.330|5|Blériot lands after flying across the Channel
1922|25.740|32.601|3|Howard Carter opens Tutankhamun's tomb
1927|48.969|2.441|5|Lindbergh lands after the first solo flight across the Atlantic
1928|51.517|-0.174|2|Fleming discovers penicillin
1947|-16.030|-142.470|20|Thor Heyerdahl's Kon-Tiki raft reaches Polynesia
1953|52.204|0.118|2|Watson and Crick announce the structure of DNA
1953|27.988|86.925|5|Hillary and Tenzing reach the top of Everest
1957|45.920|63.340|20|Sputnik, the first satellite, is launched
1961|45.920|63.340|20|Yuri Gagarin is launched into space
1969|28.608|-80.604|10|Apollo 11 launches for the Moon
1989|46.234|6.055|3|Tim Berners-Lee proposes the World Wide Web
1996|55.860|-3.200|5|Dolly the sheep is cloned
2012|46.234|6.055|3|The Higgs boson is discovered
2007|37.784|-122.403|5|Steve Jobs unveils the iPhone
1666|52.809|-0.631|10|Newton watches an apple fall, or so the story goes
1856|51.226|6.951|5|Workers find the first recognised Neanderthal skeleton
1901|47.574|-52.684|10|Marconi receives the first radio signal across the Atlantic
1947|34.906|-117.884|30|Chuck Yeager breaks the sound barrier
1967|-33.941|18.463|5|The first human heart transplant
1974|11.167|40.633|30|The 3.2 million year old skeleton Lucy is found
`),
  },
  {
    id: 'sport',
    title: 'Great sporting moments',
    category: 'sport',
    region: 'world',
    events: parseEvents(`
1896|37.968|23.741|2|The first modern Olympics open
1924|45.920|6.870|5|The first Winter Olympics are held
1930|-34.894|-56.153|3|The first football World Cup final is played
1936|52.515|13.239|2|Jesse Owens wins four Olympic golds
1950|-22.912|-43.230|2|Uruguay stun Brazil in the deciding World Cup match
1954|51.746|-1.239|2|Roger Bannister runs the first sub-four-minute mile
1966|51.556|-0.280|2|England win the World Cup
1968|19.332|-99.192|2|Bob Beamon's giant long jump
1974|-4.330|15.310|5|Ali beats Foreman in the Rumble in the Jungle
1975|14.620|121.050|5|Ali and Frazier fight the Thrilla in Manila
1980|44.280|-73.980|5|USA beat the Soviet Union in the Miracle on Ice
1986|19.303|-99.150|2|Maradona scores the Hand of God goal
1995|-26.197|28.061|2|Mandela hands the Rugby World Cup to South Africa
1998|48.924|2.360|2|France win their first World Cup
1999|41.381|2.123|2|Manchester United win the Champions League in stoppage time
2005|41.074|28.766|3|Liverpool come back from 3–0 down to win the Champions League
2008|39.993|116.396|2|Usain Bolt wins the 100 m in 9.69
2009|52.515|13.239|2|Usain Bolt sets the 100 m world record of 9.58
2012|51.538|-0.016|2|Super Saturday at the London Olympics
2014|-19.866|-43.971|2|Germany beat Brazil 7–1
2022|25.420|51.490|3|Messi wins the World Cup
2021|35.678|139.715|3|Karsten Warholm smashes the 400 m hurdles world record
1960|41.890|12.491|3|Abebe Bikila wins the Olympic marathon barefoot
1972|64.140|-21.878|5|Bobby Fischer beats Boris Spassky at chess
1976|45.500|-73.570|10|Nadia Comăneci scores the first perfect 10 at the Olympics
1988|37.516|127.073|3|Ben Johnson wins the 100 m, then fails a drug test
1992|41.442|2.232|10|The American basketball Dream Team wins Olympic gold
2016|52.620|-1.142|3|Leicester City lift the Premier League trophy
2019|48.216|16.396|3|Eliud Kipchoge runs a marathon in under two hours
`),
  },
  {
    id: 'culture',
    title: 'Art, music and film',
    category: 'culture',
    region: 'world',
    events: parseEvents(`
1498|45.466|9.171|2|The Last Supper is finished
1503|43.770|11.250|5|Leonardo begins painting the Mona Lisa
1599|51.508|-0.097|2|Shakespeare's Globe Theatre opens
1642|52.370|4.890|5|Rembrandt paints The Night Watch
1791|48.208|16.370|3|Mozart's The Magic Flute premieres
1824|48.208|16.370|3|Beethoven's Ninth Symphony premieres
1876|49.960|11.580|3|The first Bayreuth Festival opens
1879|55.680|12.586|3|Ibsen's A Doll's House premieres
1893|59.913|10.740|10|Munch paints The Scream
1895|48.871|2.331|2|The Lumière brothers hold the first public film screening
1913|48.866|2.303|2|The Rite of Spring causes a riot at its premiere
1923|34.134|-118.321|3|The Hollywood sign goes up
1955|33.812|-117.919|3|Disneyland opens
1961|53.406|-2.988|2|The Beatles play the Cavern Club for the first time
1964|40.764|-73.983|3|The Beatles appear on The Ed Sullivan Show
1969|51.532|-0.178|1|The Beatles walk across Abbey Road for an album cover
1969|41.701|-74.880|3|The Woodstock festival
1973|-33.857|151.215|1|The Sydney Opera House opens
1974|50.823|-0.139|3|ABBA win Eurovision with Waterloo
1977|35.046|-90.023|3|Elvis Presley dies at Graceland
1980|40.776|-73.976|1|John Lennon is shot outside the Dakota
1985|51.556|-0.280|2|Queen steal the show at Live Aid
1985|57.700|11.970|5|Bobbysocks win Norway's first Eurovision
1997|43.268|-2.934|2|The Guggenheim Museum opens
2009|55.780|37.540|5|Alexander Rybak wins Eurovision with a record score
1882|41.404|2.174|1|Construction of the Sagrada Família begins
1889|48.884|2.333|1|The Moulin Rouge opens
1929|34.101|-118.342|3|The first Academy Awards are handed out
1956|46.005|8.953|5|The first Eurovision Song Contest
1959|43.128|-93.386|20|Buddy Holly dies in a plane crash
`),
  },
  {
    id: 'disasters',
    title: 'Volcanoes and quakes',
    category: 'nature',
    region: 'world',
    events: parseEvents(`
79|40.821|14.426|5|Vesuvius erupts
1755|38.707|-9.137|10|An earthquake and tsunami destroy Lisbon
1815|-8.250|118.000|20|Mount Tambora erupts, causing a year without a summer
1883|-6.102|105.423|10|Krakatoa explodes
1902|14.810|-61.170|5|Mount Pelée destroys the town of Saint-Pierre
1906|37.770|-122.420|10|An earthquake and fire destroy much of San Francisco
1908|60.890|101.890|30|A blast flattens forest at Tunguska
1934|62.230|7.420|5|A rockslide sends a giant wave through Tafjord
1960|-38.240|-73.050|50|The strongest earthquake ever recorded
1963|63.300|-20.600|10|The island of Surtsey rises from the sea
1976|39.630|118.180|20|The Tangshan earthquake
1980|46.200|-122.190|5|Mount St. Helens erupts
1991|15.140|120.350|5|Mount Pinatubo erupts
2004|3.316|95.854|50|An undersea quake sets off the Boxing Day tsunami
2005|29.950|-90.070|20|Hurricane Katrina floods New Orleans
2010|63.630|-19.620|5|Eyjafjallajökull's ash cloud grounds flights across Europe
2022|-20.550|-175.390|10|The Hunga Tonga volcano erupts
1871|41.869|-87.646|15|A great fire destroys most of central Chicago
1923|35.690|139.692|50|The Great Kantō earthquake
1937|40.033|-74.354|5|The airship Hindenburg bursts into flames
1986|6.438|10.299|20|A cloud of gas from a lake suffocates sleeping villages
2010|18.536|-72.346|30|A huge earthquake devastates Haiti
2023|37.200|37.200|100|Powerful twin earthquakes hit Turkey and Syria
`),
  },
  {
    id: 'norway',
    title: 'Norwegian history',
    category: 'history',
    region: 'norway',
    events: parseEvents(`
872|58.940|5.660|5|Harald Fairhair wins the Battle of Hafrsfjord
1030|63.796|11.561|3|Olav Haraldsson falls at Stiklestad
1349|60.392|5.324|5|The Black Death reaches Norway by ship
1623|59.668|9.650|5|A silver-mining town is founded by Christian IV
1624|59.909|10.738|3|Christiania is founded after Oslo burns
1718|59.118|11.394|3|Charles XII of Sweden is shot at Fredriksten
1814|60.330|11.258|2|The constitution is signed at Eidsvoll
1825|58.970|5.730|5|The sloop Restauration sails for America
1876|59.913|10.735|3|Peer Gynt premieres with Grieg's music
1906|63.427|10.397|2|Haakon VII is crowned in Nidaros Cathedral
1940|59.672|10.612|3|The German cruiser Blücher is sunk at Drøbak
1940|68.438|17.427|10|The battles of Narvik
1943|59.870|8.490|5|Saboteurs blow up the heavy water plant at Vemork
1944|69.727|30.045|10|The Red Army liberates Kirkenes
1952|59.925|10.733|3|Oslo hosts the Winter Olympics
1969|56.550|3.210|20|Oil is found at Ekofisk
1981|59.949|10.734|2|Norway beat England 2–1 in football
1994|61.115|10.466|5|The Lillehammer Winter Olympics
1998|60.197|11.100|3|Oslo's new main airport opens
2000|61.070|7.500|15|The world's longest road tunnel opens
2008|59.907|10.753|1|The Oslo Opera House opens
1066|53.990|-0.912|5|Harald Hardrada falls at Stamford Bridge
1612|61.771|9.535|15|Farmers ambush Scottish mercenaries at Kringen
1940|60.928|11.715|10|The government is handed emergency powers after fleeing Oslo
1980|56.549|3.210|50|The Alexander Kielland oil platform capsizes
`),
  },
];
