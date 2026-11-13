export interface UsState {
  name: string;
  capital: string;
}

export const US_STATES: UsState[] = `
Alabama|Montgomery
Alaska|Juneau
Arizona|Phoenix
Arkansas|Little Rock
California|Sacramento
Colorado|Denver
Connecticut|Hartford
Delaware|Dover
Florida|Tallahassee
Georgia|Atlanta
Hawaii|Honolulu
Idaho|Boise
Illinois|Springfield
Indiana|Indianapolis
Iowa|Des Moines
Kansas|Topeka
Kentucky|Frankfort
Louisiana|Baton Rouge
Maine|Augusta
Maryland|Annapolis
Massachusetts|Boston
Michigan|Lansing
Minnesota|Saint Paul
Mississippi|Jackson
Missouri|Jefferson City
Montana|Helena
Nebraska|Lincoln
Nevada|Carson City
New Hampshire|Concord
New Jersey|Trenton
New Mexico|Santa Fe
New York|Albany
North Carolina|Raleigh
North Dakota|Bismarck
Ohio|Columbus
Oklahoma|Oklahoma City
Oregon|Salem
Pennsylvania|Harrisburg
Rhode Island|Providence
South Carolina|Columbia
South Dakota|Pierre
Tennessee|Nashville
Texas|Austin
Utah|Salt Lake City
Vermont|Montpelier
Virginia|Richmond
Washington|Olympia
West Virginia|Charleston
Wisconsin|Madison
Wyoming|Cheyenne
`
  .trim()
  .split('\n')
  .map((line) => {
    const [name, capital] = line.split('|');
    return { name, capital };
  });

/** Counties (fylker) from 1 January 2024. */
export const NORWEGIAN_COUNTIES: string[][] = [
  ['Oslo'],
  ['Akershus'],
  ['Østfold'],
  ['Buskerud'],
  ['Vestfold'],
  ['Telemark'],
  ['Innlandet'],
  ['Agder'],
  ['Rogaland'],
  ['Vestland'],
  ['Møre og Romsdal', 'More and Romsdal'],
  ['Trøndelag'],
  ['Nordland'],
  ['Troms', 'Romsa'],
  ['Finnmark', 'Finnmárku'],
];

export const NORWEGIAN_MUNICIPALITIES = `
Oslo Bergen Trondheim Stavanger Bærum Kristiansand Drammen Asker Lillestrøm Fredrikstad Sandnes Tromsø Sarpsborg Skien Bodø
Larvik Tønsberg Arendal Karmøy Haugesund Porsgrunn Moss Hamar Ringsaker Halden Molde Lillehammer Gjøvik Harstad Kongsberg Narvik
Alta Steinkjer Elverum Hammerfest Vadsø Vardø Røros Trysil Tynset Oppdal Lom Vågå Lærdal Aurland Voss Stord Vinje Tinn Seljord
Hemsedal Gol Rauma Sunndal Surnadal Vefsn Rana Hemnes Saltdal Fauske Vågan Flakstad Moskenes Værøy Røst Andøy Senja Lyngen
Kautokeino Karasjok Båtsfjord Berlevåg Lebesby Gamvik Kongsvinger Ullensaker Nittedal Vestby Frogn Nesodden Levanger Verdal
Namsos Orkland Melhus Malvik Stjørdal Klepp Time Hå Eigersund Sokndal Flekkefjord Farsund Lindesnes Grimstad Risør Tvedestrand
`
  .trim()
  .split(/\s+/);

const MUNICIPALITIES_BY_COUNTY: Record<string, string> = {
  Akershus: 'Bærum Asker Lillestrøm Lørenskog Nordre_Follo Ullensaker Eidsvoll Ås Frogn Nesodden Nittedal Rælingen Enebakk Aurskog-Høland Gjerdrum Vestby Hurdal Nannestad',
  Østfold: 'Fredrikstad Sarpsborg Moss Halden Indre_Østfold Råde Rakkestad Hvaler Aremark Marker Skiptvet',
  Buskerud: 'Drammen Kongsberg Ringerike Lier Hole Modum Øvre_Eiker Hol Gol Nesbyen Hemsedal Ål Flå Sigdal Krødsherad Flesberg Rollag',
  Vestfold: 'Tønsberg Sandefjord Larvik Horten Holmestrand Færder',
  Telemark: 'Skien Porsgrunn Notodden Bamble Kragerø Tinn Vinje Seljord Midt-Telemark Nome Drangedal',
  Innlandet: 'Hamar Lillehammer Gjøvik Ringsaker Elverum Kongsvinger Trysil Vågå Lom Ringebu Øyer Gausdal Nord-Fron Tynset Stange Løten Østre_Toten',
  Agder: 'Kristiansand Arendal Grimstad Lindesnes Farsund Flekkefjord Lillesand Risør Tvedestrand Valle Bykle Vennesla Evje_og_Hornnes',
  Rogaland: 'Stavanger Sandnes Haugesund Karmøy Sola Randaberg Klepp Time Hå Eigersund Strand Sauda Hjelmeland Suldal Tysvær Sokndal',
  Vestland: 'Bergen Voss Stord Askøy Øygarden Bjørnafjorden Kvinnherad Sogndal Sunnfjord Kinn Ullensvang Lærdal Aurland Luster Stryn Eidfjord Årdal',
  'Møre og Romsdal': 'Ålesund Molde Kristiansund Ørsta Volda Sunndal Rauma Stranda Averøy Surnadal Hustadvika Sula Giske',
  Trøndelag: 'Trondheim Steinkjer Stjørdal Levanger Namsos Røros Orkland Malvik Melhus Oppdal Verdal Frøya Hitra Selbu',
  Nordland: 'Bodø Narvik Rana Vefsn Vågan Vestvågøy Sortland Fauske Brønnøy Alstahaug Andøy Hadsel Lødingen Moskenes Flakstad Meløy Saltdal',
  Troms: 'Tromsø Harstad Senja Målselv Bardu Lyngen Balsfjord Nordreisa Skjervøy Kvæfjord Storfjord',
  Finnmark: 'Alta Hammerfest Vadsø Vardø Sør-Varanger Kautokeino Karasjok Nordkapp Porsanger Tana Båtsfjord Berlevåg Måsøy Lebesby',
};

/** Municipalities and their county after the 2024 county split. Underscores in the lists stand for spaces. */
export const MUNICIPALITY_COUNTIES: { municipality: string; county: string }[] = Object.entries(MUNICIPALITIES_BY_COUNTY).flatMap(([county, names]) =>
  names.split(' ').map((name) => ({ municipality: name.replace(/_/g, ' '), county })),
);
