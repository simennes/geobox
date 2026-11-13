import type { Difficulty } from './countries';

export interface Landmark {
  id: string;
  label: string;
  /** English Wikipedia title; its lead image is the photo. */
  wikiTitle: string;
  countryCode: string;
  /** Empty for sites outside a city. */
  city: string;
  difficulty: Difficulty;
  altNames: string[];
}

const DIFFICULTY_BY_LETTER: Record<string, Difficulty> = { e: 'easy', m: 'medium', h: 'hard' };

/** One landmark per line: label|wikiTitle|countryCode|city|e/m/h|alt names separated by commas. */
function parseLandmarks(text: string): Landmark[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [label, wikiTitle, countryCode, city, difficulty, altNames] = line.split('|');
      return {
        id: wikiTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        label,
        wikiTitle,
        countryCode,
        city,
        difficulty: DIFFICULTY_BY_LETTER[difficulty],
        altNames: altNames ? altNames.split(',') : [],
      };
    });
}

export const LANDMARKS = parseLandmarks(`
Eiffel Tower|Eiffel Tower|fr|Paris|e|
Mont-Saint-Michel|Mont-Saint-Michel|fr||m|Mont Saint Michel
Arc de Triomphe|Arc de Triomphe|fr|Paris|e|
Notre-Dame de Paris|Notre-Dame de Paris|fr|Paris|e|Notre Dame
Louvre Pyramid|Louvre Pyramid|fr|Paris|m|Louvre
Colosseum|Colosseum|it|Rome|e|Colosseo
Leaning Tower of Pisa|Leaning Tower of Pisa|it|Pisa|e|Tower of Pisa
Trevi Fountain|Trevi Fountain|it|Rome|m|
Florence Cathedral|Florence Cathedral|it|Florence|m|Duomo
Rialto Bridge|Rialto Bridge|it|Venice|m|
St. Peter's Basilica|St. Peter's Basilica|va|Vatican City|m|St Peters
Sagrada Família|Sagrada Família|es|Barcelona|e|
Alhambra|Alhambra|es|Granada|m|
Park Güell|Park Güell|es|Barcelona|h|
Big Ben|Big Ben|gb|London|e|Elizabeth Tower
Tower Bridge|Tower Bridge|gb|London|e|
Buckingham Palace|Buckingham Palace|gb|London|m|
Stonehenge|Stonehenge|gb||e|
Edinburgh Castle|Edinburgh Castle|gb|Edinburgh|m|
Brandenburg Gate|Brandenburg Gate|de|Berlin|e|
Neuschwanstein Castle|Neuschwanstein Castle|de||m|Neuschwanstein
Cologne Cathedral|Cologne Cathedral|de|Cologne|m|Kölner Dom
Acropolis|Acropolis of Athens|gr|Athens|e|Parthenon
Charles Bridge|Charles Bridge|cz|Prague|m|
Matterhorn|Matterhorn|ch||m|
Little Mermaid|The Little Mermaid (statue)|dk|Copenhagen|m|
Hallgrímskirkja|Hallgrímskirkja|is|Reykjavík|h|
Atomium|Atomium|be|Brussels|m|
Manneken Pis|Manneken Pis|be|Brussels|h|
Belém Tower|Belém Tower|pt|Lisbon|h|
Hungarian Parliament|Hungarian Parliament Building|hu|Budapest|h|
Schönbrunn Palace|Schönbrunn Palace|at|Vienna|h|Schonbrunn
Rijksmuseum|Rijksmuseum|nl|Amsterdam|h|
Kinderdijk|Kinderdijk|nl||h|
Wawel Castle|Wawel Castle|pl|Kraków|h|Wawel
Preikestolen|Preikestolen|no||m|Pulpit Rock
Geirangerfjord|Geirangerfjord|no||m|Geiranger
Hagia Sophia|Hagia Sophia|tr|Istanbul|m|Ayasofya
Saint Basil's Cathedral|Saint Basil's Cathedral|ru|Moscow|e|St Basil's
Winter Palace|Winter Palace|ru|Saint Petersburg|h|Hermitage
Statue of Liberty|Statue of Liberty|us|New York City|e|
Empire State Building|Empire State Building|us|New York City|e|
Golden Gate Bridge|Golden Gate Bridge|us|San Francisco|e|
White House|White House|us|Washington, D.C.|e|
Hollywood Sign|Hollywood Sign|us|Los Angeles|e|
Space Needle|Space Needle|us|Seattle|m|
Mount Rushmore|Mount Rushmore|us||e|
Grand Canyon|Grand Canyon|us||e|
CN Tower|CN Tower|ca|Toronto|m|
Château Frontenac|Château Frontenac|ca|Quebec City|h|
Christ the Redeemer|Christ the Redeemer (statue)|br|Rio de Janeiro|e|Cristo Redentor
Sugarloaf Mountain|Sugarloaf Mountain|br|Rio de Janeiro|m|Pão de Açúcar
Machu Picchu|Machu Picchu|pe||e|
Chichén Itzá|Chichen Itza|mx||m|
Moai|Moai|cl||m|Easter Island statues
Torres del Paine|Torres del Paine National Park|cl||h|
Obelisco de Buenos Aires|Obelisco de Buenos Aires|ar|Buenos Aires|h|Obelisco
Panama Canal|Panama Canal|pa||m|
Pyramids of Giza|Giza pyramid complex|eg|Giza|e|Pyramids
Great Sphinx|Great Sphinx of Giza|eg|Giza|e|Sphinx
Abu Simbel|Abu Simbel temples|eg||h|
Table Mountain|Table Mountain|za|Cape Town|m|
Kilimanjaro|Mount Kilimanjaro|tz||m|
Hassan II Mosque|Hassan II Mosque|ma|Casablanca|h|
Great Mosque of Djenné|Great Mosque of Djenné|ml|Djenné|h|
Lalibela churches|Rock-hewn Churches, Lalibela|et|Lalibela|h|Lalibela
Petra|Petra|jo||m|
Burj Khalifa|Burj Khalifa|ae|Dubai|e|
Burj Al Arab|Burj Al Arab|ae|Dubai|m|
Sheikh Zayed Grand Mosque|Sheikh Zayed Grand Mosque|ae|Abu Dhabi|h|
Taj Mahal|Taj Mahal|in|Agra|e|
Golden Temple|Golden Temple|in|Amritsar|h|Harmandir Sahib
Great Wall|Great Wall of China|cn||e|
Forbidden City|Forbidden City|cn|Beijing|m|
Terracotta Army|Terracotta Army|cn|Xi'an|m|
Oriental Pearl Tower|Oriental Pearl Tower|cn|Shanghai|h|
Mount Fuji|Mount Fuji|jp||e|Fuji
Tokyo Tower|Tokyo Tower|jp|Tokyo|m|
Fushimi Inari-taisha|Fushimi Inari-taisha|jp|Kyoto|h|Fushimi Inari
Kinkaku-ji|Kinkaku-ji|jp|Kyoto|h|Golden Pavilion
Angkor Wat|Angkor Wat|kh|Siem Reap|m|
Petronas Towers|Petronas Towers|my|Kuala Lumpur|m|
Marina Bay Sands|Marina Bay Sands|sg|Singapore|m|
Borobudur|Borobudur|id||h|
Shwedagon Pagoda|Shwedagon Pagoda|mm|Yangon|h|
Wat Arun|Wat Arun|th|Bangkok|h|
Ha Long Bay|Ha Long Bay|vn||m|Halong Bay
Gyeongbokgung|Gyeongbokgung|kr|Seoul|h|
Sydney Opera House|Sydney Opera House|au|Sydney|e|
Sydney Harbour Bridge|Sydney Harbour Bridge|au|Sydney|m|
Uluru|Uluru|au||m|Ayers Rock
Milford Sound|Milford Sound|nz||h|
Sky Tower|Sky Tower (Auckland)|nz|Auckland|h|
`);

export const NORWEGIAN_LANDMARK_PHOTOS = parseLandmarks(`
Preikestolen|Preikestolen|no||e|Pulpit Rock
Trolltunga|Trolltunga|no||e|
Kjeragbolten|Kjeragbolten|no||m|Kjerag
Geirangerfjord|Geirangerfjord|no||e|Geiranger
Nidaros Cathedral|Nidaros Cathedral|no|Trondheim|e|Nidarosdomen
Bryggen|Bryggen|no|Bergen|e|
Oslo Opera House|Oslo Opera House|no|Oslo|e|Operahuset
Holmenkollbakken|Holmenkollbakken|no|Oslo|e|Holmenkollen
Atlantic Ocean Road|Atlantic Ocean Road|no||m|Atlanterhavsveien
Arctic Cathedral|Arctic Cathedral|no|Tromsø|m|Ishavskatedralen
Frogner Park|Frogner Park|no|Oslo|m|Vigelandsparken,Vigeland Park,Frognerparken
Borgund Stave Church|Borgund Stave Church|no||m|Borgund stavkirke
Urnes Stave Church|Urnes Stave Church|no||h|Urnes stavkirke
Akershus Fortress|Akershus Fortress|no|Oslo|m|Akershus festning
Royal Palace|Royal Palace, Oslo|no|Oslo|e|Slottet
Oslo City Hall|Oslo City Hall|no|Oslo|m|Rådhuset
Stortinget|Storting building|no|Oslo|m|Storting
North Cape|North Cape (Norway)|no||e|Nordkapp
Trollstigen|Trollstigen|no||m|
Vøringsfossen|Vøringsfossen|no||m|
Flåm Line|Flåm Line|no||m|Flåmsbana
Reine|Reine|no||m|
Steilneset Memorial|Steilneset Memorial|no|Vardø|h|Steilneset
Svolværgeita|Svolværgeita|no||h|
Torghatten|Torghatten|no||h|
Fløyen|Fløyen|no|Bergen|m|
Seven Sisters|Seven Sisters (waterfall)|no||h|De syv søstre
Galdhøpiggen|Galdhøpiggen|no||h|
Briksdalsbreen|Briksdalsbreen|no||h|
Kristiansten Fortress|Kristiansten Fortress|no|Trondheim|h|Kristiansten festning
Lindesnes Lighthouse|Lindesnes Lighthouse|no||h|Lindesnes fyr
`);
