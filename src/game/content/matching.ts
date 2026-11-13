import type { CategoryId } from '../../shared/types';
import { COUNTRIES, COUNTRIES_WITH_CAPITAL, getCountryDifficulty, isCountryInContinentGroup, isWellKnownCountry, type ContinentGroupId } from './countries';
import { WIKIDATA_MATCH_PAIRS } from './wikidata';

export interface MatchPair {
  left: string;
  right: string;
  leftFlag?: string;
}

export interface MatchTopic {
  id: string;
  title: string;
  category: CategoryId;
  question: string;
  pairs: MatchPair[];
}

/** Lines are `left|right`. */
function parsePairs(text: string): MatchPair[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [left, right] = line.split('|').map((s) => s.trim());
      if (!left || !right) throw new Error(`Bad match line: ${line}`);
      return { left, right };
    });
}

function createTopic(id: string, title: string, category: CategoryId, question: string, text: string): MatchTopic {
  const pairs = parsePairs(text);
  const knownLefts = new Set(pairs.map((p) => p.left.toLowerCase()));
  const fetched = (WIKIDATA_MATCH_PAIRS[id] ?? []).filter((p) => !knownLefts.has(p.left.toLowerCase()));
  return { id, title, category, question, pairs: [...pairs, ...fetched] };
}

function createCapitalTopic(group: ContinentGroupId, title: string): MatchTopic {
  const pairs = COUNTRIES_WITH_CAPITAL.filter((c) => c.unMember && isWellKnownCountry(c) && isCountryInContinentGroup(c.code, group)).map((c) => ({
    left: c.name,
    right: c.capital!,
    leftFlag: c.code,
  }));
  return { id: `capitals-${group}`, title: `Capitals of ${title}`, category: 'geography', question: 'Match each country to its capital', pairs };
}

const flagTopic: MatchTopic = {
  id: 'flags',
  title: 'Flags',
  category: 'geography',
  question: 'Match each flag to its country',
  pairs: COUNTRIES.filter((c) => c.unMember && getCountryDifficulty(c) !== 'hard').map((c) => ({ left: '', right: c.name, leftFlag: c.code })),
};

export const MATCH_TOPICS: MatchTopic[] = [
  createCapitalTopic('europe', 'Europe'),
  createCapitalTopic('asia', 'Asia'),
  createCapitalTopic('africa', 'Africa'),
  createCapitalTopic('americas', 'the Americas'),
  flagTopic,
  createTopic(
    'currencies',
    'Currencies',
    'geography',
    'Match each country to its currency',
    `
Japan|Yen
China|Yuan
India|Rupee
United Kingdom|Pound sterling
Russia|Rouble
Brazil|Real
South Africa|Rand
Poland|Złoty
Hungary|Forint
Czechia|Koruna
Thailand|Baht
South Korea|Won
Vietnam|Dong
Israel|Shekel
Turkey|Lira
Switzerland|Swiss franc
Indonesia|Rupiah
Malaysia|Ringgit
Philippines|Peso
Bangladesh|Taka
Ukraine|Hryvnia
Romania|Leu
Bulgaria|Lev
Iceland|Króna
Nigeria|Naira
Ghana|Cedi
Kenya|Shilling
Saudi Arabia|Riyal
Kuwait|Dinar
Morocco|Dirham
Peru|Sol
Venezuela|Bolívar
Costa Rica|Colón
Guatemala|Quetzal
Paraguay|Guaraní
Georgia|Lari
Armenia|Dram
Azerbaijan|Manat
Kazakhstan|Tenge
Mongolia|Tögrög
Cambodia|Riel
Laos|Kip
Myanmar|Kyat
Papua New Guinea|Kina
Botswana|Pula
Zambia|Kwacha
Angola|Kwanza
Ethiopia|Birr
Sierra Leone|Leone
Haiti|Gourde
Panama|Balboa
Nicaragua|Córdoba
Honduras|Lempira
Albania|Lek
North Macedonia|Denar
Serbia|Dinar
Moldova|Leu
`,
  ),
  createTopic(
    'landmarks',
    'Landmarks',
    'geography',
    'Match each landmark to its city',
    `
Eiffel Tower|Paris
Colosseum|Rome
Big Ben|London
Statue of Liberty|New York
Sagrada Família|Barcelona
Brandenburg Gate|Berlin
Christ the Redeemer|Rio de Janeiro
Sydney Opera House|Sydney
Burj Khalifa|Dubai
Golden Gate Bridge|San Francisco
Hagia Sophia|Istanbul
Red Square|Moscow
Forbidden City|Beijing
Petronas Towers|Kuala Lumpur
CN Tower|Toronto
Space Needle|Seattle
Little Mermaid|Copenhagen
Atomium|Brussels
Manneken Pis|Brussels
Charles Bridge|Prague
Acropolis|Athens
Alhambra|Granada
Tower Bridge|London
Gateway Arch|St. Louis
Taj Mahal|Agra
Marina Bay Sands|Singapore
Tokyo Skytree|Tokyo
Leaning Tower|Pisa
Rialto Bridge|Venice
Belém Tower|Lisbon
Vigeland Park|Oslo
Bryggen|Bergen
Nidaros Cathedral|Trondheim
Arctic Cathedral|Tromsø
Western Wall|Jerusalem
Brooklyn Bridge|New York
Hollywood Sign|Los Angeles
Las Ramblas|Barcelona
Ponte Vecchio|Florence
Kremlin|Moscow
Blue Mosque|Istanbul
Chain Bridge|Budapest
Grand Place|Brussels
Wawel Castle|Kraków
Hallgrímskirkja|Reykjavík
Vasa Museum|Stockholm
Prado Museum|Madrid
Rijksmuseum|Amsterdam
Pyramids of Giza|Cairo
The Bund|Shanghai
Victoria Peak|Hong Kong
Table Mountain|Cape Town
Sugarloaf Mountain|Rio de Janeiro
Angkor Wat|Siem Reap
Golden Pavilion|Kyoto
Sultan Qaboos Mosque|Muscat
Tivoli Gardens|Copenhagen
Old Town Square|Prague
`,
  ),
  createTopic(
    'dishes',
    'National dishes',
    'food',
    'Match each dish to its country',
    `
Sushi|Japan
Paella|Spain
Pizza|Italy
Pierogi|Poland
Goulash|Hungary
Moussaka|Greece
Fårikål|Norway
Haggis|Scotland
Poutine|Canada
Tacos|Mexico
Feijoada|Brazil
Pad thai|Thailand
Pho|Vietnam
Kimchi|South Korea
Peking duck|China
Bobotie|South Africa
Ceviche|Peru
Asado|Argentina
Bratwurst|Germany
Wiener schnitzel|Austria
Fondue|Switzerland
Croissant|France
Smørrebrød|Denmark
Kebab|Turkey
Borscht|Ukraine
Pastel de nata|Portugal
Fish and chips|England
Irish stew|Ireland
Butter chicken|India
Nasi goreng|Indonesia
Adobo|Philippines
Jollof rice|Nigeria
Injera|Ethiopia
Couscous|Morocco
Hummus|Lebanon
Ghormeh sabzi|Iran
Pavlova|New Zealand
Meat pie|Australia
Stroopwafel|Netherlands
Waffles|Belgium
Karelian pie|Finland
Surströmming|Sweden
Pelmeni|Russia
Khachapuri|Georgia
Plov|Uzbekistan
Bánh mì|Vietnam
Ramen|Japan
Laksa|Malaysia
Cevapi|Bosnia and Herzegovina
Sarmale|Romania
Gallo pinto|Costa Rica
Arepa|Venezuela
Bigos|Poland
Hákarl|Iceland
Clam chowder|United States
Jerk chicken|Jamaica
Ropa vieja|Cuba
Mole|Mexico
Biltong|South Africa
`,
  ),
  createTopic(
    'languages',
    'Languages',
    'geography',
    'Match each country to its main language',
    `
Brazil|Portuguese
Mexico|Spanish
Iran|Persian
Pakistan|Urdu
Bangladesh|Bengali
Ethiopia|Amharic
Kenya|Swahili
Israel|Hebrew
Finland|Finnish
Hungary|Hungarian
Greece|Greek
Turkey|Turkish
Vietnam|Vietnamese
Thailand|Thai
Japan|Japanese
South Korea|Korean
Indonesia|Indonesian
Philippines|Filipino
Egypt|Arabic
Ukraine|Ukrainian
Poland|Polish
Netherlands|Dutch
Austria|German
Iceland|Icelandic
Romania|Romanian
Albania|Albanian
Georgia|Georgian
Armenia|Armenian
Mongolia|Mongolian
Cambodia|Khmer
Laos|Lao
Myanmar|Burmese
Sri Lanka|Sinhala
Nepal|Nepali
Afghanistan|Pashto
Estonia|Estonian
Latvia|Latvian
Lithuania|Lithuanian
Malta|Maltese
Madagascar|Malagasy
Somalia|Somali
Haiti|Haitian Creole
Paraguay|Guaraní
Kazakhstan|Kazakh
Azerbaijan|Azerbaijani
`,
  ),
  createTopic(
    'norwayCounties',
    'Norwegian towns',
    'geography',
    'Match each town to its county',
    `
Bergen|Vestland
Stavanger|Rogaland
Trondheim|Trøndelag
Tromsø|Troms
Bodø|Nordland
Kristiansand|Agder
Drammen|Buskerud
Fredrikstad|Østfold
Lillehammer|Innlandet
Ålesund|Møre og Romsdal
Alta|Finnmark
Tønsberg|Vestfold
Skien|Telemark
Lillestrøm|Akershus
Haugesund|Rogaland
Molde|Møre og Romsdal
Hamar|Innlandet
Arendal|Agder
Harstad|Troms
Narvik|Nordland
Hammerfest|Finnmark
Sandefjord|Vestfold
Porsgrunn|Telemark
Sarpsborg|Østfold
Kongsberg|Buskerud
Steinkjer|Trøndelag
Førde|Vestland
Asker|Akershus
`,
  ),
  createTopic(
    'inventors',
    'Inventors',
    'science',
    'Match each invention to its inventor',
    `
Telephone|Alexander Graham Bell
Light bulb|Thomas Edison
Printing press|Johannes Gutenberg
World Wide Web|Tim Berners-Lee
Dynamite|Alfred Nobel
Radio|Guglielmo Marconi
Penicillin|Alexander Fleming
Steam engine|James Watt
Aeroplane|Wright brothers
Telegraph|Samuel Morse
Television|John Logie Baird
Cash register|James Ritty
Polio vaccine|Jonas Salk
Smallpox vaccine|Edward Jenner
Diesel engine|Rudolf Diesel
Revolver|Samuel Colt
Paper clip|Johan Vaaler
Cheese slicer|Thor Bjørklund
Aerosol can|Erik Rotheim
Periodic table|Dmitri Mendeleev
Mobile phone|Martin Cooper
Lego brick|Ole Kirk Christiansen
Jeans|Levi Strauss
Safety razor|King C. Gillette
Phonograph|Thomas Edison
Alternating current motor|Nikola Tesla
Barometer|Evangelista Torricelli
Mercury thermometer|Daniel Fahrenheit
Celsius scale|Anders Celsius
Pasteurisation|Louis Pasteur
Braille|Louis Braille
Saxophone|Adolphe Sax
Bicycle|Karl Drais
Motor car|Karl Benz
Jet engine|Frank Whittle
Hovercraft|Christopher Cockerell
Rubik's Cube|Ernő Rubik
Tetris|Alexey Pajitnov
Linux|Linus Torvalds
Python|Guido van Rossum
Zipper|Whitcomb Judson
Hot air balloon|Montgolfier brothers
Lightning rod|Benjamin Franklin
Dishwasher|Josephine Cochrane
`,
  ),
  createTopic(
    'discoveries',
    'Scientists',
    'science',
    'Match each scientist to what they are known for',
    `
Isaac Newton|Laws of motion
Albert Einstein|Theory of relativity
Charles Darwin|Evolution by natural selection
Marie Curie|Radioactivity
Gregor Mendel|Laws of heredity
Nicolaus Copernicus|Sun-centred solar system
Galileo Galilei|Moons of Jupiter
Edwin Hubble|Expanding universe
Dmitri Mendeleev|Periodic table
Louis Pasteur|Germ theory
Alexander Fleming|Penicillin
Watson and Crick|DNA double helix
Ernest Rutherford|Atomic nucleus
Niels Bohr|Model of the atom
Max Planck|Quantum theory
Johannes Kepler|Laws of planetary motion
Michael Faraday|Electromagnetic induction
James Clerk Maxwell|Equations of electromagnetism
Alfred Wegener|Continental drift
Carl Linnaeus|Naming of species
Kristian Birkeland|Northern lights explained
Stephen Hawking|Black hole radiation
Rosalind Franklin|Photo 51
Archimedes|Buoyancy principle
Pythagoras|Right-angled triangles
Euclid|Elements of geometry
Antoine Lavoisier|Oxygen and combustion
Wilhelm Röntgen|X-rays
Robert Hooke|Cells
Edmond Halley|Comet orbits
Alan Turing|Theory of computation
Ada Lovelace|First computer program
Jane Goodall|Chimpanzee behaviour
Fridtjof Nansen|Crossing Greenland
Ole Rømer|Speed of light measured
Tycho Brahe|Precise star catalogue
`,
  ),
  createTopic(
    'elements',
    'Element symbols',
    'science',
    'Match each element to its symbol',
    `
Gold|Au
Silver|Ag
Iron|Fe
Lead|Pb
Copper|Cu
Tin|Sn
Mercury|Hg
Sodium|Na
Potassium|K
Tungsten|W
Antimony|Sb
Hydrogen|H
Helium|He
Carbon|C
Nitrogen|N
Oxygen|O
Fluorine|F
Neon|Ne
Magnesium|Mg
Aluminium|Al
Silicon|Si
Phosphorus|P
Sulfur|S
Chlorine|Cl
Argon|Ar
Calcium|Ca
Titanium|Ti
Chromium|Cr
Manganese|Mn
Cobalt|Co
Nickel|Ni
Zinc|Zn
Arsenic|As
Bromine|Br
Krypton|Kr
Strontium|Sr
Iodine|I
Xenon|Xe
Platinum|Pt
Uranium|U
Plutonium|Pu
Radon|Rn
Lithium|Li
Beryllium|Be
Boron|B
Selenium|Se
Bismuth|Bi
Cadmium|Cd
`,
  ),
  createTopic(
    'units',
    'Units',
    'science',
    'Match each quantity to its SI unit',
    `
Force|Newton
Energy|Joule
Power|Watt
Electric current|Ampere
Voltage|Volt
Resistance|Ohm
Frequency|Hertz
Pressure|Pascal
Electric charge|Coulomb
Temperature|Kelvin
Amount of substance|Mole
Luminous intensity|Candela
Magnetic flux density|Tesla
Capacitance|Farad
Radioactivity|Becquerel
Inductance|Henry
Magnetic flux|Weber
Absorbed radiation dose|Gray
Equivalent radiation dose|Sievert
Mass|Kilogram
`,
  ),
  createTopic(
    'gods',
    'Greek and Roman gods',
    'history',
    'Match each Greek god to their Roman name',
    `
Zeus|Jupiter
Hera|Juno
Poseidon|Neptune
Ares|Mars
Aphrodite|Venus
Hermes|Mercury
Athena|Minerva
Artemis|Diana
Hephaestus|Vulcan
Demeter|Ceres
Dionysus|Bacchus
Hades|Pluto
Hestia|Vesta
Cronus|Saturn
Eros|Cupid
Persephone|Proserpina
Gaia|Terra
Eos|Aurora
Nike|Victoria
Tyche|Fortuna
`,
  ),
  createTopic(
    'norseGods',
    'Norse mythology',
    'history',
    'Match each figure to what they are known for',
    `
Odin|Ravens Huginn and Muninn
Thor|Hammer Mjølnir
Freyja|Cats pulling her chariot
Loki|Trickery
Heimdall|Guarding Bifrost
Balder|Killed by mistletoe
Tyr|Lost a hand to Fenris
Frigg|Queen of Asgard
Hel|Realm of the dead
Njord|Sea and wind
Freyr|Ship Skidbladnir
Idun|Apples of youth
Bragi|Poetry
Skadi|Skiing and hunting
Ran|Net that drowns sailors
Sleipnir|Eight legs
Jormungandr|Encircles Midgard
Fenrir|Giant wolf
`,
  ),
  createTopic(
    'leaders',
    'World leaders',
    'history',
    'Match each leader to the country they led',
    `
Winston Churchill|United Kingdom
Charles de Gaulle|France
Otto von Bismarck|Germany
Abraham Lincoln|United States
Nelson Mandela|South Africa
Mahatma Gandhi|India
Mao Zedong|China
Fidel Castro|Cuba
Josip Broz Tito|Yugoslavia
Gro Harlem Brundtland|Norway
Golda Meir|Israel
Indira Gandhi|India
Kemal Atatürk|Turkey
Simón Bolívar|Venezuela
Juan Perón|Argentina
Olof Palme|Sweden
Angela Merkel|Germany
Margaret Thatcher|United Kingdom
Mikhail Gorbachev|Soviet Union
Lech Wałęsa|Poland
Václav Havel|Czechia
Jacinda Ardern|New Zealand
Pierre Trudeau|Canada
Kwame Nkrumah|Ghana
Jomo Kenyatta|Kenya
Ho Chi Minh|Vietnam
Gamal Abdel Nasser|Egypt
Sukarno|Indonesia
Lee Kuan Yew|Singapore
Ayatollah Khomeini|Iran
Haile Selassie|Ethiopia
Einar Gerhardsen|Norway
Urho Kekkonen|Finland
Benito Mussolini|Italy
Francisco Franco|Spain
António Salazar|Portugal
Napoleon Bonaparte|France
Peter the Great|Russia
`,
  ),
  createTopic(
    'explorers',
    'Explorers',
    'history',
    'Match each explorer to their achievement',
    `
Roald Amundsen|First to the South Pole
Christopher Columbus|Reached the Americas in 1492
Ferdinand Magellan|First voyage around the world
Vasco da Gama|Sea route to India
Leif Erikson|Vinland
Neil Armstrong|First on the Moon
Yuri Gagarin|First human in space
Edmund Hillary|First up Everest
Marco Polo|Travels to Kublai Khan
James Cook|Mapped eastern Australia
Thor Heyerdahl|Kon-Tiki raft
Fridtjof Nansen|Fram drift in the Arctic
Ernest Shackleton|Endurance expedition
Robert Peary|Claimed the North Pole
Hernán Cortés|Conquered the Aztecs
Francisco Pizarro|Conquered the Incas
Ibn Battuta|Travels across the Islamic world
Abel Tasman|Reached New Zealand
Lewis and Clark|Crossed the American West
David Livingstone|Victoria Falls
Valentina Tereshkova|First woman in space
Erik the Red|Settled Greenland
Bartolomeu Dias|Rounded the Cape of Good Hope
Amerigo Vespucci|Gave his name to America
`,
  ),
  createTopic(
    'authors',
    'Authors',
    'culture',
    'Match each book to its author',
    `
Hamlet|William Shakespeare
Pride and Prejudice|Jane Austen
1984|George Orwell
War and Peace|Leo Tolstoy
Crime and Punishment|Fyodor Dostoevsky
Don Quixote|Miguel de Cervantes
A Doll's House|Henrik Ibsen
Hunger|Knut Hamsun
Pippi Longstocking|Astrid Lindgren
The Little Mermaid|Hans Christian Andersen
Harry Potter|J.K. Rowling
The Lord of the Rings|J.R.R. Tolkien
The Hobbit|J.R.R. Tolkien
The Great Gatsby|F. Scott Fitzgerald
Moby-Dick|Herman Melville
Les Misérables|Victor Hugo
The Old Man and the Sea|Ernest Hemingway
One Hundred Years of Solitude|Gabriel García Márquez
The Metamorphosis|Franz Kafka
Frankenstein|Mary Shelley
Dracula|Bram Stoker
Sophie's World|Jostein Gaarder
The Da Vinci Code|Dan Brown
Murder on the Orient Express|Agatha Christie
Oliver Twist|Charles Dickens
The Shining|Stephen King
To Kill a Mockingbird|Harper Lee
Brave New World|Aldous Huxley
The Catcher in the Rye|J.D. Salinger
The Divine Comedy|Dante Alighieri
Faust|Johann Wolfgang von Goethe
The Odyssey|Homer
Alice's Adventures in Wonderland|Lewis Carroll
The Little Prince|Antoine de Saint-Exupéry
The Snowman|Jo Nesbø
My Struggle|Karl Ove Knausgård
Peer Gynt|Henrik Ibsen
Kristin Lavransdatter|Sigrid Undset
The Girl with the Dragon Tattoo|Stieg Larsson
The Hunger Games|Suzanne Collins
Twilight|Stephenie Meyer
The Road|Cormac McCarthy
Animal Farm|George Orwell
Jane Eyre|Charlotte Brontë
Wuthering Heights|Emily Brontë
Treasure Island|Robert Louis Stevenson
The Jungle Book|Rudyard Kipling
Madame Bovary|Gustave Flaubert
Norwegian Wood|Haruki Murakami
The Alchemist|Paulo Coelho
`,
  ),
  createTopic(
    'painters',
    'Painters',
    'culture',
    'Match each painting to its painter',
    `
Mona Lisa|Leonardo da Vinci
The Scream|Edvard Munch
The Starry Night|Vincent van Gogh
The Persistence of Memory|Salvador Dalí
Guernica|Pablo Picasso
Girl with a Pearl Earring|Johannes Vermeer
The Night Watch|Rembrandt
The Birth of Venus|Sandro Botticelli
The Kiss|Gustav Klimt
Water Lilies|Claude Monet
The Creation of Adam|Michelangelo
The Last Supper|Leonardo da Vinci
American Gothic|Grant Wood
Campbell's Soup Cans|Andy Warhol
The Garden of Earthly Delights|Hieronymus Bosch
Las Meninas|Diego Velázquez
The Great Wave off Kanagawa|Hokusai
Bridal Procession on the Hardanger Fjord|Tidemand and Gude
Liberty Leading the People|Eugène Delacroix
The Son of Man|René Magritte
Nighthawks|Edward Hopper
The School of Athens|Raphael
A Sunday Afternoon on La Grande Jatte|Georges Seurat
Wanderer above the Sea of Fog|Caspar David Friedrich
The Hay Wain|John Constable
The Third of May 1808|Francisco Goya
Composition with Red, Blue and Yellow|Piet Mondrian
The Two Fridas|Frida Kahlo
Olympia|Édouard Manet
The Card Players|Paul Cézanne
Dance at Le Moulin de la Galette|Pierre-Auguste Renoir
Soria Moria Castle|Theodor Kittelsen
Number 5, 1948|Jackson Pollock
Les Demoiselles d'Avignon|Pablo Picasso
Black Square|Kazimir Malevich
`,
  ),
  createTopic(
    'directors',
    'Film directors',
    'culture',
    'Match each film to its director',
    `
Jaws|Steven Spielberg
Pulp Fiction|Quentin Tarantino
The Godfather|Francis Ford Coppola
Titanic|James Cameron
Inception|Christopher Nolan
Psycho|Alfred Hitchcock
2001: A Space Odyssey|Stanley Kubrick
Taxi Driver|Martin Scorsese
Alien|Ridley Scott
Star Wars|George Lucas
The Lord of the Rings|Peter Jackson
Spirited Away|Hayao Miyazaki
Parasite|Bong Joon-ho
Fight Club|David Fincher
Forrest Gump|Robert Zemeckis
The Seventh Seal|Ingmar Bergman
Pan's Labyrinth|Guillermo del Toro
Avatar|James Cameron
Barbie|Greta Gerwig
Oppenheimer|Christopher Nolan
Dune|Denis Villeneuve
Get Out|Jordan Peele
The Grand Budapest Hotel|Wes Anderson
Kill Bill|Quentin Tarantino
E.T.|Steven Spielberg
The Shining|Stanley Kubrick
Goodfellas|Martin Scorsese
Blade Runner|Ridley Scott
Mad Max: Fury Road|George Miller
Gladiator|Ridley Scott
Amélie|Jean-Pierre Jeunet
Pirates of the Caribbean|Gore Verbinski
Jurassic World: Fallen Kingdom|J.A. Bayona
The Worst Person in the World|Joachim Trier
Kon-Tiki|Joachim Rønning and Espen Sandberg
Reservoir Dogs|Quentin Tarantino
Edward Scissorhands|Tim Burton
Lost in Translation|Sofia Coppola
La La Land|Damien Chazelle
Everything Everywhere All at Once|Daniels
The Matrix|The Wachowskis
No Country for Old Men|Coen brothers
`,
  ),
  createTopic(
    'tvShows',
    'TV characters',
    'culture',
    'Match each character to their TV show',
    `
Walter White|Breaking Bad
Jon Snow|Game of Thrones
Michael Scott|The Office
Rachel Green|Friends
Sheldon Cooper|The Big Bang Theory
Homer Simpson|The Simpsons
Tony Soprano|The Sopranos
Don Draper|Mad Men
Eleven|Stranger Things
Ted Mosby|How I Met Your Mother
Leslie Knope|Parks and Recreation
Jerry Seinfeld|Seinfeld
Eric Cartman|South Park
Peter Griffin|Family Guy
Rick Sanchez|Rick and Morty
Tyrion Lannister|Game of Thrones
Saul Goodman|Better Call Saul
Logan Roy|Succession
Carmy Berzatto|The Bear
Wednesday Addams|Wednesday
Ted Lasso|Ted Lasso
Dale Cooper|Twin Peaks
Fox Mulder|The X-Files
Basil Fawlty|Fawlty Towers
Mr. Bean|Mr. Bean
Joel Miller|The Last of Us
Geralt of Rivia|The Witcher
Thomas Shelby|Peaky Blinders
Nate Archibald|Gossip Girl
Dwight Schrute|The Office
Kenny McCormick|South Park
Isak Valtersen|Skam
Arthur Shelby|Peaky Blinders
Daenerys Targaryen|Game of Thrones
Lorelai Gilmore|Gilmore Girls
Carrie Bradshaw|Sex and the City
Gregory House|House
`,
  ),
  createTopic(
    'bands',
    'Band members',
    'music',
    'Match each musician to their band',
    `
Freddie Mercury|Queen
Mick Jagger|The Rolling Stones
Bono|U2
Kurt Cobain|Nirvana
Chris Martin|Coldplay
Thom Yorke|Radiohead
Robert Plant|Led Zeppelin
James Hetfield|Metallica
Axl Rose|Guns N' Roses
Anthony Kiedis|Red Hot Chili Peppers
Dave Grohl|Foo Fighters
Morten Harket|a-ha
Agnetha Fältskog|ABBA
Noel Gallagher|Oasis
Damon Albarn|Blur
Jim Morrison|The Doors
Roger Waters|Pink Floyd
Billie Joe Armstrong|Green Day
Chester Bennington|Linkin Park
Brandon Flowers|The Killers
Alex Turner|Arctic Monkeys
Jon Bon Jovi|Bon Jovi
Steven Tyler|Aerosmith
Ozzy Osbourne|Black Sabbath
Bruce Dickinson|Iron Maiden
Sting|The Police
Debbie Harry|Blondie
Gwen Stefani|No Doubt
Beyoncé|Destiny's Child
Harry Styles|One Direction
Justin Timberlake|NSYNC
Paul McCartney|The Beatles
Brian Johnson|AC/DC
Dolores O'Riordan|The Cranberries
Dan Reynolds|Imagine Dragons
Adam Levine|Maroon 5
Hayley Williams|Paramore
Joey Tempest|Europe
Per Gessle|Roxette
`,
  ),
  createTopic(
    'instruments',
    'Instruments',
    'music',
    'Match each musician to their instrument',
    `
Jimi Hendrix|Guitar
Yo-Yo Ma|Cello
Louis Armstrong|Trumpet
John Coltrane|Saxophone
Ringo Starr|Drums
Itzhak Perlman|Violin
Lang Lang|Piano
Ole Bull|Violin
Flea|Bass guitar
James Galway|Flute
Benny Goodman|Clarinet
Ravi Shankar|Sitar
Glenn Gould|Piano
Jaco Pastorius|Bass guitar
Buddy Rich|Drums
Miles Davis|Trumpet
Charlie Parker|Saxophone
Jacqueline du Pré|Cello
Leif Ove Andsnes|Piano
Truls Mørk|Cello
Larry Adler|Harmonica
Ludovico Einaudi|Piano
Eddie Van Halen|Guitar
`,
  ),
  createTopic(
    'composers',
    'Composers',
    'music',
    'Match each work to its composer',
    `
The Four Seasons|Antonio Vivaldi
Moonlight Sonata|Ludwig van Beethoven
The Magic Flute|Wolfgang Amadeus Mozart
Swan Lake|Pyotr Tchaikovsky
Peer Gynt Suite|Edvard Grieg
The Blue Danube|Johann Strauss II
Bolero|Maurice Ravel
The Planets|Gustav Holst
Carmen|Georges Bizet
Messiah|George Frideric Handel
Brandenburg Concertos|Johann Sebastian Bach
Clair de Lune|Claude Debussy
Rhapsody in Blue|George Gershwin
The Rite of Spring|Igor Stravinsky
Finlandia|Jean Sibelius
Ride of the Valkyries|Richard Wagner
La traviata|Giuseppe Verdi
Madama Butterfly|Giacomo Puccini
New World Symphony|Antonín Dvořák
Canon in D|Johann Pachelbel
Hungarian Rhapsodies|Franz Liszt
Gymnopédies|Erik Satie
Carmina Burana|Carl Orff
Also sprach Zarathustra|Richard Strauss
The Nutcracker|Pyotr Tchaikovsky
Minute Waltz|Frédéric Chopin
The Barber of Seville|Gioachino Rossini
Pictures at an Exhibition|Modest Mussorgsky
The Moldau|Bedřich Smetana
`,
  ),
  createTopic(
    'clubs',
    'Football clubs',
    'sport',
    'Match each club to its city',
    `
Juventus|Turin
Bayern|Munich
Ajax|Amsterdam
Celtic|Glasgow
Benfica|Lisbon
Galatasaray|Istanbul
Olympiacos|Piraeus
Boca Juniors|Buenos Aires
Flamengo|Rio de Janeiro
Anderlecht|Brussels
Rosenborg|Trondheim
Brann|Bergen
Viking|Stavanger
Vålerenga|Oslo
Feyenoord|Rotterdam
PSV|Eindhoven
Napoli|Naples
Paris Saint-Germain|Paris
Everton|Liverpool
Zenit|Saint Petersburg
Inter|Milan
Lazio|Rome
Rangers|Glasgow
Hearts|Edinburgh
River Plate|Buenos Aires
Corinthians|São Paulo
Al Ahly|Cairo
Al Hilal|Riyadh
Fenerbahçe|Istanbul
Panathinaikos|Athens
Rapid|Vienna
Legia|Warsaw
Hertha|Berlin
Schalke|Gelsenkirchen
Odd|Skien
Start|Kristiansand
Lyn|Oslo
Atlético|Madrid
Dinamo Zagreb|Zagreb
Red Star|Belgrade
Sparta|Prague
Fiorentina|Florence
Real Sociedad|San Sebastián
Athletic Club|Bilbao
Club Brugge|Bruges
Shakhtar|Donetsk
`,
  ),
  createTopic(
    'sportTerms',
    'Sport terms',
    'sport',
    'Match each term to its sport',
    `
Love|Tennis
Birdie|Golf
Touchdown|American football
Home run|Baseball
Slam dunk|Basketball
Checkmate|Chess
Bullseye|Darts
Try|Rugby
Wicket|Cricket
Power play|Ice hockey
Ippon|Judo
Telemark landing|Ski jumping
Stone|Curling
Deuce|Tennis
Eagle|Golf
Knockout|Boxing
Pit stop|Formula 1
Spike|Volleyball
Butterfly|Swimming
Dismount|Gymnastics
Yellow jersey|Cycling
Penalty corner|Field hockey
Maximum break|Snooker
En garde|Fencing
Shuttlecock|Badminton
Gutter|Bowling
Puck|Ice hockey
Free throw|Basketball
Scrum|Rugby
Ollie|Skateboarding
Axel|Figure skating
Peloton|Cycling
Dohyō|Sumo
Crawl|Swimming
Slalom gate|Alpine skiing
Caddie|Golf
Touchback|American football
Innings|Cricket
Face-off|Ice hockey
Alley-oop|Basketball
Hole in one|Golf
`,
  ),
  createTopic(
    'olympics',
    'Olympic hosts',
    'sport',
    'Match each Olympic Games to its host city',
    `
1952 Winter|Oslo
1994 Winter|Lillehammer
2016 Summer|Rio de Janeiro
2012 Summer|London
2008 Summer|Beijing
2004 Summer|Athens
2000 Summer|Sydney
1996 Summer|Atlanta
1992 Summer|Barcelona
1988 Summer|Seoul
1984 Summer|Los Angeles
1980 Summer|Moscow
1976 Summer|Montreal
1972 Summer|Munich
1968 Summer|Mexico City
1964 Summer|Tokyo
1960 Summer|Rome
1936 Summer|Berlin
1912 Summer|Stockholm
1920 Summer|Antwerp
2024 Summer|Paris
2018 Winter|Pyeongchang
2014 Winter|Sochi
2010 Winter|Vancouver
2006 Winter|Turin
2002 Winter|Salt Lake City
1998 Winter|Nagano
1992 Winter|Albertville
1988 Winter|Calgary
1984 Winter|Sarajevo
1980 Winter|Lake Placid
1972 Winter|Sapporo
1968 Winter|Grenoble
1964 Winter|Innsbruck
1960 Winter|Squaw Valley
1956 Winter|Cortina d'Ampezzo
2022 Winter|Beijing
1956 Summer|Melbourne
1952 Summer|Helsinki
1948 Summer|London
`,
  ),
  createTopic(
    'athletes',
    'Athletes',
    'sport',
    'Match each athlete to their sport',
    `
Usain Bolt|Sprinting
Michael Phelps|Swimming
Serena Williams|Tennis
Tiger Woods|Golf
Magnus Carlsen|Chess
Marit Bjørgen|Cross-country skiing
Erling Haaland|Football
Wayne Gretzky|Ice hockey
Michael Jordan|Basketball
Simone Biles|Gymnastics
Muhammad Ali|Boxing
Lewis Hamilton|Formula 1
Karsten Warholm|400 m hurdles
Jakob Ingebrigtsen|Middle distance running
Viktor Hovland|Golf
Casper Ruud|Tennis
Ole Einar Bjørndalen|Biathlon
Aksel Lund Svindal|Alpine skiing
Kjetil André Aamodt|Alpine skiing
Grete Waitz|Marathon
Sonja Henie|Figure skating
Tom Brady|American football
Babe Ruth|Baseball
Sachin Tendulkar|Cricket
Jonah Lomu|Rugby
Phil Taylor|Darts
Ronnie O'Sullivan|Snooker
Tony Hawk|Skateboarding
Shaun White|Snowboarding
Eddy Merckx|Cycling
Mondo Duplantis|Pole vault
Ada Hegerberg|Football
Johannes Høsflot Klæbo|Cross-country skiing
Therese Johaug|Cross-country skiing
Mikaela Shiffrin|Alpine skiing
Kelly Slater|Surfing
Valentino Rossi|MotoGP
Teddy Riner|Judo
Novak Djokovic|Tennis
Tadej Pogačar|Cycling
`,
  ),
  createTopic(
    'animalGroups',
    'Animal groups',
    'nature',
    'Match each animal to its group name',
    `
Lions|Pride
Crows|Murder
Wolves|Pack
Fish|School
Geese|Gaggle
Owls|Parliament
Cows|Herd
Bees|Swarm
Ants|Colony
Whales|Pod
Flamingos|Flamboyance
Zebras|Dazzle
Kangaroos|Mob
Rhinos|Crash
Jellyfish|Smack
Hyenas|Cackle
Ravens|Unkindness
Giraffes|Tower
Penguins|Waddle
Sheep|Flock
Puppies|Litter
Monkeys|Troop
Hippos|Bloat
Starlings|Murmuration
Butterflies|Kaleidoscope
Bats|Cauldron
Ferrets|Business
Cats|Clowder
Lapwings|Deceit
`,
  ),
  createTopic(
    'animalYoung',
    'Baby animals',
    'nature',
    'Match each animal to the name of its young',
    `
Kangaroo|Joey
Cow|Calf
Horse|Foal
Sheep|Lamb
Goat|Kid
Pig|Piglet
Dog|Puppy
Cat|Kitten
Bear|Cub
Deer|Fawn
Swan|Cygnet
Goose|Gosling
Duck|Duckling
Frog|Tadpole
Owl|Owlet
Eagle|Eaglet
Hare|Leveret
Hedgehog|Hoglet
Eel|Elver
Pigeon|Squab
Salmon|Smolt
Butterfly|Caterpillar
Rabbit|Kit
Seal|Pup
Hen|Chick
Oyster|Spat
Platypus|Puggle
Turkey|Poult
`,
  ),
  createTopic(
    'habitats',
    'Native animals',
    'nature',
    'Match each animal to the country it is native to',
    `
Kiwi|New Zealand
Koala|Australia
Giant panda|China
Lemur|Madagascar
Komodo dragon|Indonesia
Bald eagle|United States
Quokka|Australia
Tasmanian devil|Australia
Okapi|DR Congo
Proboscis monkey|Malaysia
Galápagos tortoise|Ecuador
Kakapo|New Zealand
Axolotl|Mexico
Bengal tiger|India
Polar bear|Canada
Llama|Peru
Capybara|Brazil
Ibex|Switzerland
Saiga antelope|Kazakhstan
Japanese macaque|Japan
Fennec fox|Algeria
Puffin|Iceland
Platypus|Australia
`,
  ),
  createTopic(
    'drinks',
    'Drinks',
    'food',
    'Match each drink to its home country',
    `
Sake|Japan
Tequila|Mexico
Ouzo|Greece
Akevitt|Norway
Grappa|Italy
Vodka|Russia
Pisco|Peru
Whisky|Scotland
Champagne|France
Port|Portugal
Sangria|Spain
Guinness|Ireland
Soju|South Korea
Raki|Turkey
Caipirinha|Brazil
Mate|Argentina
Kvass|Russia
Masala chai|India
Glühwein|Germany
Lassi|India
Bubble tea|Taiwan
Mojito|Cuba
Pilsner|Czechia
Jägermeister|Germany
Aperol spritz|Italy
Baijiu|China
Arak|Lebanon
Kahlúa|Mexico
Becherovka|Czechia
Brennivín|Iceland
Retsina|Greece
`,
  ),
  createTopic(
    'cheeses',
    'Cheeses',
    'food',
    'Match each cheese to its country',
    `
Brie|France
Camembert|France
Roquefort|France
Parmesan|Italy
Mozzarella|Italy
Gorgonzola|Italy
Gouda|Netherlands
Edam|Netherlands
Cheddar|England
Stilton|England
Feta|Greece
Halloumi|Cyprus
Brunost|Norway
Jarlsberg|Norway
Gamalost|Norway
Emmental|Switzerland
Gruyère|Switzerland
Manchego|Spain
Danablu|Denmark
Havarti|Denmark
Västerbotten|Sweden
Paneer|India
Oaxaca|Mexico
Queso fresco|Mexico
Leipäjuusto|Finland
Tilsit|Germany
Oscypek|Poland
`,
  ),
  createTopic(
    'brands',
    'Brands',
    'culture',
    'Match each brand to its home country',
    `
IKEA|Sweden
Lego|Denmark
Nokia|Finland
Samsung|South Korea
Toyota|Japan
Volvo|Sweden
Ferrari|Italy
Nestlé|Switzerland
Adidas|Germany
Zara|Spain
Heineken|Netherlands
Rolex|Switzerland
Spotify|Sweden
Tesla|United States
Huawei|China
Tata|India
Red Bull|Austria
Philips|Netherlands
Equinor|Norway
Freia|Norway
Peugeot|France
Škoda|Czechia
Hyundai|South Korea
Sony|Japan
Carlsberg|Denmark
Bosch|Germany
Lacoste|France
Gucci|Italy
Burberry|United Kingdom
Rolls-Royce|United Kingdom
Embraer|Brazil
Lenovo|China
Infosys|India
Kia|South Korea
Fiat|Italy
Seat|Spain
Supercell|Finland
Novo Nordisk|Denmark
Kongsberg|Norway
Tine|Norway
`,
  ),
  createTopic(
    'abbreviations',
    'Abbreviations',
    'history',
    'Match each abbreviation to what it stands for',
    `
NATO|North Atlantic Treaty Organization
UN|United Nations
EU|European Union
NASA|National Aeronautics and Space Administration
UNESCO|UN Educational, Scientific and Cultural Organization
WHO|World Health Organization
FIFA|Fédération Internationale de Football Association
OPEC|Organization of the Petroleum Exporting Countries
DNA|Deoxyribonucleic acid
GDP|Gross domestic product
CEO|Chief executive officer
HTML|HyperText Markup Language
GPS|Global Positioning System
LED|Light-emitting diode
NRK|Norsk rikskringkasting
NSB|Norges Statsbaner
IMF|International Monetary Fund
CERN|European Organization for Nuclear Research
UEFA|Union of European Football Associations
ASAP|As soon as possible
RSVP|Répondez s'il vous plaît
PIN|Personal identification number
laser|Light amplification by stimulated emission of radiation
radar|Radio detection and ranging
scuba|Self-contained underwater breathing apparatus
CPU|Central processing unit
USB|Universal Serial Bus
WWF|World Wide Fund for Nature
ESA|European Space Agency
EFTA|European Free Trade Association
`,
  ),
];
