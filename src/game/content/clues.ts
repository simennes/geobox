import type { AnswerEntry } from '../../shared/answers';
import type { CategoryId } from '../../shared/types';
import type { BlurPicture, BlurTopic } from '../modes/blurReveal';
import { COUNTRY_BY_CODE, COUNTRY_ENTRIES, COUNTRY_NAMES } from './countries';
import { addNorwegianAnswerAliases } from './norwegian';

const CLUES_PER_ITEM = 5;

/** Lines are "answer;alt;alt | clue | clue | clue | clue | clue", clues from hard to easy. */
function parseClueItems(text: string): { names: string[]; clues: string[] }[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [answer, ...clues] = line.split('|').map((s) => s.trim());
      if (clues.length !== CLUES_PER_ITEM) throw new Error(`Clue item needs ${CLUES_PER_ITEM} clues: ${answer}`);
      return { names: answer.split(';').map((s) => s.trim()), clues };
    });
}

function createClueTopic(id: string, title: string, category: CategoryId, question: string, text: string): BlurTopic {
  const items = parseClueItems(text);
  const universe: AnswerEntry[] = addNorwegianAnswerAliases(items.map((item) => ({ id: item.names[0], names: item.names })), id);
  const pictures: BlurPicture[] = items.map((item) => ({ image: null, flagCode: null, clues: item.clues, answerId: item.names[0], answerLabel: item.names[0] }));
  return { id, title, category, question, universe, suggestions: items.map((item) => item.names[0]), pictures };
}

/** Answers are country codes. */
function createCountryClueTopic(id: string, title: string, text: string): BlurTopic {
  const pictures: BlurPicture[] = parseClueItems(text).map((item) => {
    const country = COUNTRY_BY_CODE.get(item.names[0]);
    if (!country) throw new Error(`Unknown country code in clues: ${item.names[0]}`);
    return { image: null, flagCode: null, clues: item.clues, answerId: country.code, answerLabel: country.name };
  });
  return { id, title, category: 'geography', question: 'Which country is this?', universe: COUNTRY_ENTRIES, suggestions: COUNTRY_NAMES, pictures };
}

export const CLUE_TOPICS: BlurTopic[] = [
  createCountryClueTopic(
    'countries',
    'Mystery countries',
    `
no | Its constitution from 1814 is among the oldest still in use | It has the world's longest road tunnel | Its oil fund is the world's largest sovereign wealth fund | It tops the medal table at many Winter Olympics | Its capital is Oslo
se | It has not fought a war since 1814 | Alfred Nobel was born here | IKEA, Volvo and Spotify come from here | ABBA won Eurovision for it in 1974 | Its capital is Stockholm
dk | Its flag is said to be the oldest national flag still in use | Greenland and the Faroe Islands belong to its kingdom | LEGO was invented here | The Little Mermaid statue is in its capital | Its capital is Copenhagen
fi | It has around 188,000 lakes | It was part of the Russian Empire until 1917 | Nokia and Angry Birds come from here | Santa Claus officially lives in its Lapland region | Its capital is Helsinki
is | Its parliament, the Althing, was founded in 930 | It has no standing army | A 2010 volcanic eruption here grounded flights across Europe | Björk comes from here | Its capital is Reykjavík
jp | It is made up of four main islands and thousands of smaller ones | Its bullet trains began running in 1964 | Its flag is a red circle on white | Sushi, anime and Nintendo come from here | Its capital is Tokyo
au | It has more than 10,000 beaches | Its capital was built as a compromise between two rival cities | The Great Barrier Reef lies off its coast | Kangaroos and koalas live here | Its biggest city is Sydney
br | It borders every South American country except Chile and Ecuador | Its capital was moved inland in 1960 | It has won the men's football World Cup five times | Most of the Amazon rainforest lies here | Rio de Janeiro is here
eg | It controls a canal that opened in 1869 | The Aswan High Dam holds back Lake Nasser here | Cleopatra ruled it | The Nile flows through it to the Mediterranean | The pyramids of Giza are here
in | Its constitution is the longest written national constitution | It recognises 22 official languages | Its film industry makes more films than any other | It became the world's most populous country in 2023 | The Taj Mahal is here
cn | It uses a single time zone despite spanning five | Paper, gunpowder and the compass were invented here | Giant pandas live here | The Great Wall runs across it | Its capital is Beijing
us | It bought Alaska from Russia in 1867 | Its national anthem is about a flag over Fort McHenry | Its flag has 13 stripes | Hollywood is here | Its capital is Washington, D.C.
ca | It has the longest coastline of any country | It has two official languages | Ice hockey is its national winter sport | A maple leaf is on its flag | Its biggest city is Toronto
mx | The Aztec capital Tenochtitlan stood where its capital is now | It has the largest Spanish-speaking population in the world | The Day of the Dead is one of its best-known holidays | Tacos and tequila come from here | It is the United States' southern neighbour
it | It surrounds two other independent countries | It has the most UNESCO World Heritage Sites | Its shape is often compared to a boot | Pizza and pasta come from here | Its capital is Rome
fr | It has the most time zones of any country, thanks to overseas territories | Its motto is Liberté, égalité, fraternité | It is the world's most visited country | The Tour de France is held here | The Eiffel Tower is here
de | It shares land borders with nine countries | It was reunified in 1990 | Gutenberg built his printing press here | Oktoberfest is held here | Its capital is Berlin
es | It has two cities on the North African coast | It was ruled by Francisco Franco until 1975 | The Sagrada Família is here | Flamenco and paella come from here | Its capital is Madrid
gb | Its flag combines three crosses | It has no single written constitution | It left the EU in 2020 | It is made up of England, Scotland, Wales and Northern Ireland | Its capital is London
ie | Its national symbol is a harp | A famine in the 1840s led millions to emigrate | Guinness is brewed here | St Patrick is its patron saint | Its capital is Dublin
nl | About a quarter of it lies below sea level | Its royal house is named after the French town of Orange | It has more bicycles than people | Tulips and windmills are its symbols | Its capital is Amsterdam
ch | It has four national languages | The Red Cross was founded here | It stayed neutral in both world wars | It is famous for chocolate, cheese and watches | The Matterhorn is on its border with Italy
gr | Its national anthem has 158 verses | It has about 6,000 islands | The first modern Olympics were held here in 1896 | Democracy was born here | Its capital is Athens
tr | Its founder Atatürk introduced the Latin alphabet in 1928 | Mount Ararat is here | It spans Europe and Asia | Its biggest city is Istanbul | Its capital is Ankara
ru | It has 11 time zones | It sold Alaska in 1867 | The Trans-Siberian Railway crosses it | It is the largest country in the world | Its capital is Moscow
za | It has three capital cities | It has 12 official languages | Nelson Mandela was its first black president | It hosted the 2010 FIFA World Cup | Cape Town is here
ng | It moved its capital to Abuja in 1991 | Its flag is green, white and green | Its film industry is called Nollywood | It is Africa's most populous country | Its biggest city is Lagos
ke | Its early railway was nicknamed the Lunatic Express | Its runners dominate the marathon | The Maasai Mara is here | It lies on the Equator in East Africa | Its capital is Nairobi
ar | Ushuaia, often called the southernmost city in the world, is here | The tango was born here | Lionel Messi comes from here | It won the 2022 football World Cup | Its capital is Buenos Aires
pe | Lake Titicaca is on its border | The potato was first farmed in this region | Llamas and alpacas are its symbols | Machu Picchu is here | Its capital is Lima
th | It was never colonised by a European power | Its capital's full ceremonial name is the world's longest place name | Its currency is the baht | Pad thai comes from here | Its capital is Bangkok
vn | Its biggest city was renamed after a revolutionary leader in 1976 | Its long, thin shape curves like the letter S | Pho comes from here | A long war here ended in 1975 | Its capital is Hanoi
kr | Its alphabet was created by King Sejong in the 1440s | It hosted the 2018 Winter Olympics | Samsung and Hyundai come from here | K-pop comes from here | Its capital is Seoul
nz | It was the first country to give women the vote, in 1893 | Its Māori name is Aotearoa | The Lord of the Rings films were shot here | Its rugby team is the All Blacks | Its biggest city is Auckland
pt | Its borders have barely changed since 1297 | Vasco da Gama sailed from here to India in 1497 | It is the world's largest cork producer | Cristiano Ronaldo comes from here | Its capital is Lisbon
pl | Its constitution of 1791 was Europe's first modern written one | It was split between three neighbours for 123 years | Copernicus was born here | Chopin and Marie Curie were born here | Its capital is Warsaw
cu | The Bay of Pigs invasion took place here in 1961 | It is the largest island in the Caribbean | Fidel Castro led it for nearly 50 years | It is famous for cigars and classic American cars | Its capital is Havana
ma | Its university in Fez is often called the oldest still operating | Its town Chefchaouen is painted blue | Couscous and tagine are national dishes | It reached the football World Cup semi-finals in 2022 | Marrakesh and Casablanca are here
et | It uses its own calendar, about seven years behind | Coffee is believed to have been first found here | It was never colonised, apart from an Italian occupation in 1936–41 | Haile Gebrselassie ran for it | Its capital is Addis Ababa
id | It has more than 17,000 islands | It has the world's largest Muslim population | Komodo dragons live here | Bali is part of it | Its capital is Jakarta
sa | It has no permanent rivers | Its flag has a sword and Arabic writing on green | It is one of the world's biggest oil exporters | Mecca and Medina are here | Its capital is Riyadh
at | Its red-white-red flag is one of the oldest | It is a landlocked alpine country | The Sound of Music is set here | Mozart was born here | Its capital is Vienna
`,
  ),
  createClueTopic(
    'cities',
    'Mystery cities',
    'geography',
    'Which city is this?',
    `
Paris | The Romans called it Lutetia | Its metro opened in 1900 | The Louvre is here | It is called the City of Light | The Eiffel Tower is here
London | The Romans founded it as Londinium | Its underground, opened in 1863, was the world's first | It has hosted the Olympics three times | Big Ben is here | It is the capital of the United Kingdom
New York;New York City;NYC | It was once called New Amsterdam | It has five boroughs | Wall Street is here | Times Square and Central Park are here | The Statue of Liberty is here
Tokyo | It was once called Edo | It is the world's largest metropolitan area | Shibuya Crossing is here | It hosted the Summer Olympics in 1964 and 2021 | It is the capital of Japan
Rome;Roma | Legend says it was founded in 753 BC | It has a whole country inside it | The Trevi Fountain is here | The Colosseum is here | It is the capital of Italy
Venice;Venezia | It is built on more than 100 small islands | Marco Polo came from here | Its film festival is the oldest in the world | Cars are not allowed in its centre | It is famous for canals and gondolas
Barcelona | It hosted the 1992 Olympics | Gaudí designed many of its buildings | Las Ramblas is here | Its football club plays at Camp Nou | The Sagrada Família is here
Istanbul;Constantinople | It has been called Byzantium | It was the capital of the Ottoman Empire | The Hagia Sophia is here | It lies on both sides of the Bosphorus | It is Turkey's biggest city
Cairo | Its name means 'the victorious' | Al-Azhar University here dates from 970 | It is the largest city in the Arab world | It lies on the Nile | The pyramids of Giza are at its edge
Rio de Janeiro;Rio | It was the capital of the Portuguese Empire from 1808 to 1821 | It was Brazil's capital until 1960 | Copacabana beach is here | Its carnival is the world's biggest | Christ the Redeemer looks over it
Sydney | It was founded as a penal colony in 1788 | It hosted the 2000 Olympics | Bondi Beach is here | Its harbour bridge is nicknamed the Coathanger | Its opera house is world famous
Moscow;Moskva | It burned in 1812 as Napoleon arrived | Its metro stations are famous for chandeliers and mosaics | St Basil's Cathedral is here | The Kremlin is here | It is the capital of Russia
Berlin | Its TV tower is the tallest structure in Germany | It was divided for 28 years | The Brandenburg Gate is here | Its wall fell in 1989 | It is the capital of Germany
Amsterdam | It began as a dam on the river Amstel | It is the official capital, but the government sits elsewhere | Anne Frank hid here | The Rijksmuseum and the Van Gogh Museum are here | It is famous for canals, bikes and tulips
Dubai | It was a small pearl-diving town before oil | An artificial island shaped like a palm tree is here | It hosted Expo 2020 | The world's tallest building is here | It is the biggest city in the United Arab Emirates
Los Angeles;LA | Its original Spanish name honours Our Lady the Queen of the Angels | It hosted the Olympics in 1932 and 1984 | The Walk of Fame is here | Hollywood is part of it | It is the largest city in California
Bergen | It was a trading post of the Hanseatic League | It is known for rain on more than 200 days a year | Its fish market is famous | Bryggen is here | It is Norway's second-largest city
Stockholm | It is built on 14 islands | The Vasa ship museum is here | The Nobel Prize banquet is held here | ABBA The Museum is here | It is the capital of Sweden
Copenhagen;København | Its amusement park Tivoli opened in 1843 | It is linked to Malmö by a bridge | Nyhavn is here | The Little Mermaid statue is here | It is the capital of Denmark
Athens;Athen | It is named after a goddess | It hosted the first modern Olympics in 1896 | Socrates and Plato taught here | The Parthenon is here | It is the capital of Greece
Prague;Praha | Its astronomical clock dates from 1410 | Franz Kafka was born here | The Charles Bridge is here | It is called the city of a hundred spires | It is the capital of the Czech Republic
Vienna;Wien | Its giant Ferris wheel has turned since 1897 | Sigmund Freud worked here | Mozart, Haydn and Beethoven worked here | Its New Year's Concert is broadcast worldwide | It is the capital of Austria
Mumbai;Bombay | It was built on seven islands | It was called Bombay until 1995 | The Gateway of India is here | It is India's financial capital | Bollywood is based here
Beijing;Peking | It has hosted both the Summer and the Winter Olympics | Peking duck comes from here | Tiananmen Square is here | The Forbidden City is here | It is the capital of China
Buenos Aires | Its name means 'good airs' | Its avenue 9 de Julio is one of the widest in the world | Tango was born in its port districts | Pope Francis was born here | It is the capital of Argentina
San Francisco | A great earthquake destroyed much of it in 1906 | Alcatraz prison stands in its bay | Its cable cars are famous | Silicon Valley lies just south of it | The Golden Gate Bridge is here
Jerusalem | It has been destroyed at least twice | Its Old City has four quarters | The Church of the Holy Sepulchre is here | The Western Wall is here | It is holy to Jews, Christians and Muslims
Edinburgh | Its castle sits on an extinct volcano | Arthur's Seat looks over it | J. K. Rowling wrote Harry Potter in its cafés | It hosts the world's largest arts festival | It is the capital of Scotland
Kyoto | It has around 1,600 Buddhist temples | A 1997 climate treaty is named after it | Geishas walk its Gion district | It was Japan's imperial capital for over 1,000 years | It is Japan's old capital
Trondheim | It was once called Nidaros | It was Norway's capital in the Viking Age | Rosenborg is its football club | Nidaros Cathedral is here | It is Norway's third-largest city
Las Vegas;Vegas | It was founded in 1905 as a railway town | The Hoover Dam is nearby | The Strip is here | It is known as Sin City | It is famous for its casinos
`,
  ),
  createClueTopic(
    'people',
    'Mystery people',
    'history',
    'Who is this?',
    `
Napoleon Bonaparte;Napoleon | He was born on Corsica | He sold Louisiana to the United States | He was exiled to Elba and later Saint Helena | He was defeated at Waterloo | He crowned himself Emperor of the French
Julius Caesar;Caesar | Pirates captured him as a young man | A month is named after him | He crossed the Rubicon | He was stabbed on the Ides of March | He was a Roman dictator
Cleopatra | She was of Macedonian Greek descent | She had a son with Julius Caesar | She allied with Mark Antony | Legend says she died from a snake bite | She was the last active pharaoh of Egypt
Abraham Lincoln;Lincoln | He was the tallest US president | He gave the Gettysburg Address | He issued the Emancipation Proclamation | He was shot at Ford's Theatre | He was the 16th US president
Winston Churchill;Churchill | He won the Nobel Prize in Literature | He was born at Blenheim Palace | He led the Admiralty in both world wars | He offered 'blood, toil, tears and sweat' | He was Britain's prime minister during World War II
Elizabeth II;Queen Elizabeth;Queen Elizabeth II | She trained as a mechanic during World War II | She was crowned in 1953 | Her reign lasted 70 years | Her son became Charles III | She was Britain's longest-reigning monarch
Mahatma Gandhi;Gandhi | He trained as a lawyer in London | He worked in South Africa for 21 years | He led the Salt March in 1930 | He preached non-violent resistance | He led India's independence movement
Nelson Mandela;Mandela | His clan name was Madiba | He shared the Nobel Peace Prize in 1993 | He spent 18 years on Robben Island | He was freed in 1990 after 27 years in prison | He became South Africa's first black president
Martin Luther King Jr.;Martin Luther King;MLK | He led the Montgomery bus boycott | He won the Nobel Peace Prize in 1964 | He was shot in Memphis in 1968 | A US holiday in January honours him | He gave the 'I Have a Dream' speech
Christopher Columbus;Columbus | He was born in Genoa | He sailed for the Spanish crown | His ships were the Niña, the Pinta and the Santa María | He reached the Caribbean in 1492 | He is said to have discovered America
Leonardo da Vinci;Leonardo;da Vinci | He wrote his notes in mirror writing | He sketched flying machines | He painted The Last Supper | He was an Italian Renaissance genius | He painted the Mona Lisa
William Shakespeare;Shakespeare | He married Anne Hathaway | His company played at the Globe | He was born in Stratford-upon-Avon | He wrote Hamlet and Macbeth | He wrote Romeo and Juliet
Joan of Arc;Jeanne d'Arc | She was a peasant girl from Domrémy | She said she heard the voices of saints | She lifted the siege of Orléans | She was burned at the stake in 1431 | She is called the Maid of Orléans
Genghis Khan | His birth name was Temüjin | He united the steppe tribes in 1206 | His empire became the largest connected land empire | He founded the Mongol Empire | He was the first Great Khan of the Mongols
Alexander the Great;Alexander | Aristotle was his tutor | His horse was called Bucephalus | He founded a city in Egypt named after himself | He conquered the Persian Empire | He was a king of Macedon
Henry VIII | He wrote a book defending the pope before breaking with him | He founded the Church of England | He was the father of Elizabeth I | Two of his wives were beheaded | He married six times
Marie Antoinette | She was born in Vienna | She was a daughter of Empress Maria Theresa | She married the future Louis XVI | She was guillotined in 1793 | She supposedly said 'Let them eat cake'
Vladimir Lenin;Lenin | His real surname was Ulyanov | He returned to Russia in a sealed train in 1917 | His embalmed body lies in Red Square | He led the Bolsheviks | He led the October Revolution
George Washington;Washington | He never lived in the White House | He led the Continental Army | He crossed the Delaware on Christmas night 1776 | A state and the capital are named after him | He was the first US president
Neil Armstrong;Armstrong | He flew combat missions in the Korean War | He commanded Gemini 8 | His crewmates were Buzz Aldrin and Michael Collins | He spoke of 'one small step for man' | He was the first person to walk on the Moon
Roald Amundsen;Amundsen | He was first to sail through the Northwest Passage | He disappeared in 1928 searching for a lost airship crew | He beat a British rival using sled dogs | He was Norwegian | He was first to reach the South Pole
Marco Polo | He dictated his travels while in a Genoese prison | He served Kublai Khan | He came from Venice | He travelled the Silk Road to China | A swimming pool game is named after him
Charles Darwin;Darwin | He trained as a doctor and then a clergyman | He studied finches and giant tortoises | He sailed on HMS Beagle | He wrote On the Origin of Species | He explained evolution by natural selection
Albert Einstein;Einstein | He worked in a patent office in Bern | He was offered the presidency of Israel | He won the Nobel Prize for the photoelectric effect | He developed the theory of relativity | E = mc²
Isaac Newton;Newton | He was Master of the Royal Mint | He built the first reflecting telescope | He co-invented calculus | He wrote the Principia | A falling apple supposedly inspired his theory of gravity
Marie Curie;Curie | She was born Maria Skłodowska | She named an element after her homeland | She was the first woman to win a Nobel Prize | She won Nobel Prizes in two different sciences | She pioneered research on radioactivity
Galileo Galilei;Galileo | He was tried by the Inquisition in 1633 | He discovered four moons of Jupiter | He supported Copernicus | He improved the telescope | He is called the father of modern astronomy
Nikola Tesla;Tesla | He was born in today's Croatia | He fought the 'war of the currents' with Edison | He developed alternating current systems | A unit of magnetic field strength bears his name | An electric car company is named after him
Thomas Edison;Edison | He was nicknamed the Wizard of Menlo Park | He invented the phonograph | He held more than 1,000 patents | He championed direct current against Tesla | He is credited with the practical light bulb
Fridtjof Nansen;Nansen | A passport for refugees was named after him | He won the Nobel Peace Prize in 1922 | His ship Fram drifted across the Arctic | He crossed Greenland on skis in 1888 | He was a Norwegian polar explorer
`,
  ),
  createClueTopic(
    'animals',
    'Mystery animals',
    'nature',
    'Which animal is this?',
    `
Giraffe | Its tongue can be about 50 cm long | It has the same number of neck bones as a human | Its heart weighs about 11 kg | It lives on the African savanna | It is the tallest land animal
Elephant | It can recognise itself in a mirror | Its pregnancy lasts about 22 months | It drinks and smells with its trunk | It has ivory tusks | It is the largest land animal
Penguin | Its colouring is called countershading | One species keeps its egg on its feet through the winter | It 'flies' underwater | It is a bird that cannot fly | Many live in Antarctica
Octopus | It has three hearts | Its blood is blue | It can change colour and texture | It squirts ink | It has eight arms
Kangaroo | A group of them is called a mob | It cannot easily walk backwards | Its baby is called a joey | It carries its young in a pouch | It hops and is a symbol of Australia
Polar bear | Its skin is black | Its fur is not white but see-through | It is classed as a marine mammal | It hunts seals on the sea ice | It is the largest land carnivore
Cheetah | It cannot roar | It has black 'tear marks' on its face | It can reach 100 km/h in about three seconds | It is a spotted big cat | It is the fastest land animal
Blue whale | Its tongue can weigh as much as an elephant | Its calls carry for hundreds of kilometres | It eats tiny krill | It can grow to 30 metres | It is the largest animal ever known
Koala | Its fingerprints are almost identical to ours | It sleeps up to 20 hours a day | It eats eucalyptus leaves | It is a marsupial, not a bear | It looks like a teddy bear and lives in Australia
Giant panda;Panda | It has a 'false thumb' | It eats for up to 14 hours a day | It is the symbol of WWF | It eats almost only bamboo | It is a black and white bear from China
Flamingo | It eats with its head upside down | Its chicks are grey | It often stands on one leg | Its colour comes from its food | It is a pink bird
Owl | It cannot move its eyes in their sockets | It can turn its head about 270 degrees | Its flight is almost silent | It is a symbol of wisdom | It hunts at night and hoots
Shark | Its skeleton is cartilage, not bone | Some kinds must keep swimming to breathe | It replaces thousands of teeth in its life | A 1975 Spielberg film is about one | It is a fish with a fin sticking out of the water
Dolphin | It sleeps with half its brain at a time | It uses echolocation | It breathes through a blowhole | It is a mammal, not a fish | Flipper was one
Camel | Its humps store fat, not water | It can drink about 100 litres in ten minutes | It has three eyelids | Dromedaries have one hump, Bactrians two | It is the ship of the desert
Bat | It hangs upside down to rest | Most kinds have just one pup a year | Many kinds use echolocation | It is the only mammal that can truly fly | Batman is named after it
Chameleon | Its eyes can move independently | Its tongue can be longer than its body | About half of all kinds live on Madagascar | It is a lizard | It changes colour
Hummingbird | It can fly backwards | Its heart can beat over 1,000 times a minute | It lays the smallest eggs of any bird | It hovers to drink nectar | Its wings beat so fast they hum
Crocodile | It swallows stones to help digestion | It cannot stick out its tongue | It has the strongest bite ever measured | It is a reptile with a long snout | Its close cousin is the alligator
Wolf | It was reintroduced to Yellowstone in 1995 | Its pack is usually a family | It is the ancestor of the dog | It howls | It is the big bad villain of fairy tales
Moose;Elk;Elg | Its antlers can span almost 2 metres | It can dive to eat water plants | It is the largest kind of deer | It is called 'elg' in Norway | It is the king of the Scandinavian forest
Bee;Honeybee;Honey bee | It has five eyes | It communicates with a waggle dance | Each colony has one queen | It pollinates crops | It makes honey
Snail | It has thousands of tiny teeth | It is a gastropod | It glides on a layer of slime | It carries its home on its back | It is famously slow
Peacock;Peafowl | It is India's national bird | Only the male has the long train | Its feathers have 'eyes' | It fans its tail to impress | It is a blue and green bird with a huge tail
Gorilla | It shares about 98% of its DNA with us | Adult males are called silverbacks | It beats its chest | King Kong was a giant one | It is the largest ape
Sloth | Algae grows in its fur | It comes down from its tree about once a week to go to the toilet | It can hold its breath for 40 minutes | It lives in Central and South American rainforests | It is famously slow
Lion | The females do most of the hunting | A group of them is called a pride | Only the males have a mane | It is called the king of the jungle | Simba is one
Zebra | Its pattern may keep biting flies away | Every one has a unique pattern | It is related to the horse | It lives in Africa | It has black and white stripes
Platypus | The male has a venomous spur | It finds prey by sensing electric fields | It is a mammal that lays eggs | It has a bill like a duck | It lives in eastern Australia
Ostrich | Its eye is bigger than its brain | It can run at about 70 km/h | It lays the largest egg of any living bird | It cannot fly | It is the largest bird
`,
  ),
  createClueTopic(
    'films',
    'Mystery films',
    'culture',
    'Which film is this?',
    `
Titanic | It was the first film to cost over 200 million dollars | It won 11 Oscars | Céline Dion sang its theme song | Jack and Rose meet on a ship | It is about the 'unsinkable' ship that sank
The Lion King;Lion King | Hamlet inspired its story | Elton John wrote its songs | 'Hakuna Matata' is from it | Mufasa and Scar are brothers | Simba is its hero
Star Wars | The first film came out in 1977 | John Williams wrote its music | A farm boy from Tatooine is the hero | 'May the Force be with you' | Darth Vader is the villain
Jurassic Park | It is based on a Michael Crichton novel | Scientists use DNA from mosquitoes in amber | Steven Spielberg directed it in 1993 | A T. rex chases a jeep | Dinosaurs come back to life in a theme park
The Godfather;Godfather | It is based on a novel by Mario Puzo | A horse's head ends up in a bed | Marlon Brando plays Don Vito | 'An offer he can't refuse' | It follows the Corleone mafia family
Frozen | It is loosely based on Andersen's The Snow Queen | Its kingdom Arendelle is inspired by Norway | A snowman called Olaf likes warm hugs | Elsa and Anna are sisters | 'Let It Go' is from it
Harry Potter and the Philosopher's Stone;Harry Potter;Philosopher's Stone;Sorcerer's Stone | A three-headed dog called Fluffy guards a trapdoor | Quidditch is played on broomsticks | A boy lives in a cupboard under the stairs | He goes to Hogwarts for the first time | 'You're a wizard, Harry'
Jaws | It is called the first summer blockbuster | Its mechanical star was nicknamed Bruce | 'You're gonna need a bigger boat' | A two-note theme warns of danger | A great white shark terrorises a beach town
E.T. the Extra-Terrestrial;E.T.;ET | Reese's Pieces lure the visitor out | The visitor hides among stuffed toys in a closet | Bikes fly across the Moon | 'Phone home' | An alien befriends a boy called Elliott
The Wizard of Oz;Wizard of Oz | Its ruby slippers were silver in the book | It came out in 1939 | A tin man wants a heart | 'There's no place like home' | Dorothy follows the yellow brick road
Back to the Future | The time machine needs 1.21 gigawatts | The car must hit 88 miles per hour | Doc Brown builds a time machine | Marty McFly travels back to 1955 | A DeLorean travels through time
Toy Story | It was the first fully computer-animated feature film | The toys belong to a boy called Andy | 'To infinity and beyond!' | Buzz Lightyear is a space ranger | Woody is a cowboy doll
Avatar | It became the highest-grossing film of all time | James Cameron directed it in 2009 | It is set on a moon called Pandora | The Na'vi fight humans | Its natives are tall and blue
Forrest Gump | It won Best Picture in 1995 | Its hero runs across America for over three years | 'Life is like a box of chocolates' | Tom Hanks plays the title role | 'Run, Forrest, run!'
The Matrix;Matrix | Its hero is called Thomas Anderson | Bullet time made its fight scenes famous | Keanu Reeves plays Neo | He must choose a red pill or a blue pill | Reality is a computer simulation
Shrek | It won the first Oscar for Best Animated Feature | Lord Farquaad rules Duloc | A talking donkey is the sidekick | Princess Fiona becomes an ogre at night | A green ogre lives in a swamp
Finding Nemo | Part of it is set in a dentist's fish tank | Crush is a surfer turtle | 'Just keep swimming' | Dory has short-term memory loss | A clownfish father searches for his son
The Lord of the Rings;Lord of the Rings | It was filmed in New Zealand | Its final part won 11 Oscars | A wizard shouts 'You shall not pass!' | Gollum calls it 'my precious' | Frodo must destroy the One Ring
Home Alone | It is set in a Chicago suburb | Two burglars are called the Wet Bandits | The family flies to Paris | A boy screams with his hands on his cheeks | A boy is left behind at Christmas
Pulp Fiction | It won the Palme d'Or in 1994 | A briefcase glows when opened | A 'Royale with cheese' | John Travolta and Uma Thurman dance the twist | Quentin Tarantino directed it
Mamma Mia!;Mamma Mia | It is set on a Greek island | A bride invites three men who might be her father | Meryl Streep plays Donna | All the songs are by one Swedish band | It is the ABBA musical film
Ghostbusters | Slimer is a green ghost | A giant marshmallow man attacks New York | They catch ghosts with proton packs | 'Who you gonna call?' | Scientists hunt ghosts in New York
Grease | It is set at Rydell High | The T-Birds and the Pink Ladies are gangs | John Travolta plays Danny | Olivia Newton-John plays Sandy | 'You're the One That I Want'
The Sound of Music;Sound of Music | It is set in Salzburg | The von Trapp family flees the Nazis | A nun becomes governess to seven children | 'Do-Re-Mi' | Julie Andrews sings on an alpine meadow
Rocky | Its hero trains by punching sides of beef | He runs up the steps of the Philadelphia Museum of Art | Its third film made 'Eye of the Tiger' famous | Sylvester Stallone wrote it and starred | An underdog boxer gets a title shot
`,
  ),
  createClueTopic(
    'sportStars',
    'Mystery sports stars',
    'sport',
    'Who is this?',
    `
Usain Bolt;Bolt | He grew up in Trelawny Parish | His nickname is Lightning | He won eight Olympic gold medals | He holds the 100 m world record of 9.58 seconds | He is a Jamaican sprinter
Michael Jordan;Jordan | He played professional baseball in 1994 | His shoes are called Air Jordan | He won six NBA titles with the Chicago Bulls | He wore number 23 | He is often called the greatest basketball player
Serena Williams;Serena | She won a Grand Slam while pregnant | She won 23 Grand Slam singles titles | Her sister Venus also played | She is American | She is a tennis legend
Lionel Messi;Messi | He was treated for a growth hormone deficiency as a child | He joined Barcelona aged 13 | He has won the Ballon d'Or a record eight times | He won the World Cup in 2022 | He is Argentina's football captain
Cristiano Ronaldo;Ronaldo | He was born on Madeira | He played for Manchester United, Real Madrid and Juventus | He celebrates with 'Siuuu' | He is men's football's top international scorer | He is Portugal's football star
Muhammad Ali;Ali;Cassius Clay | He won Olympic gold in 1960 | He refused to be drafted for the Vietnam War | He fought the Rumble in the Jungle | 'Float like a butterfly, sting like a bee' | He was a heavyweight boxing champion
Michael Phelps;Phelps | His arm span is about 2 metres | He won eight golds at Beijing 2008 | He has 23 Olympic gold medals | He is the most decorated Olympian ever | He is an American swimmer
Roger Federer;Federer | He was a ball boy in Basel | He won Wimbledon eight times | He won 20 Grand Slam singles titles | His rivalry with Nadal is famous | He is a Swiss tennis player
Marit Bjørgen;Bjørgen | She retired in 2018 | She won five medals at Pyeongchang 2018 | She has eight Olympic gold medals | She won 15 Olympic medals | She is a Norwegian cross-country skier
Erling Haaland;Haaland | He was born in Leeds | His father also played for Manchester City | He scored nine goals in one U20 World Cup match | He broke the Premier League scoring record in his first season | He is a Norwegian striker
Magnus Carlsen;Carlsen | He became a grandmaster aged 13 | He was world champion from 2013 to 2023 | He has the highest rating ever recorded | He grew up in Bærum | He is a Norwegian chess player
Pelé;Pele | His real name was Edson Arantes do Nascimento | He played most of his career for Santos | He scored over 1,000 goals in his career | He won three World Cups | He was a Brazilian football legend
Tiger Woods;Woods | His real first name is Eldrick | He won the Masters in 1997 aged 21 | He wears red on Sundays | He has won 15 major titles | He is a golf superstar
Simone Biles;Biles | Several moves are named after her | She pulled out of events in Tokyo citing the 'twisties' | She has the most World Championship medals of any gymnast | She is American | She is a gymnastics superstar
Wayne Gretzky;Gretzky | His number 99 is retired across the NHL | He played for the Edmonton Oilers | He has the most points in NHL history | He was called The Great One | He is a Canadian ice hockey legend
Lewis Hamilton;Hamilton | McLaren signed him at 13 | He was knighted in 2021 | He drove for Mercedes from 2013 to 2024 | He has seven world titles | He is a British Formula 1 driver
Karsten Warholm;Warholm | He is from Ulsteinvik | He rips his shirt when he wins | He ran 45.94 in Tokyo for a world record | He runs the 400 m hurdles | He is Norway's athletics star
Rafael Nadal;Nadal | He is from Mallorca | He plays left-handed although naturally right-handed | He won the French Open 14 times | He is called the King of Clay | He is a Spanish tennis player
Diego Maradona;Maradona | He played for Napoli | He won the 1986 World Cup | He scored the 'Goal of the Century' | He scored with the 'Hand of God' | He was an Argentine football legend
`,
  ),
  createClueTopic(
    'musicians',
    'Mystery musicians',
    'music',
    'Who is this?',
    `
The Beatles;Beatles | Their first single was 'Love Me Do' | They played clubs in Hamburg | Their last public show was on a rooftop | They came from Liverpool | John, Paul, George and Ringo
Elvis Presley;Elvis | He was born in Tupelo, Mississippi | He served in the US Army in Germany | He lived at Graceland | 'Hound Dog' and 'Jailhouse Rock' | He was the King of Rock and Roll
Michael Jackson;MJ | He sang lead in a family band | He owned a ranch called Neverland | His album Thriller is the best-selling ever | He wore a single white glove | He did the moonwalk
ABBA | Their name comes from the members' initials | Their songs became a musical and a film with Meryl Streep | They came back as digital avatars in 2022 | They won Eurovision in 1974 with 'Waterloo' | The Swedish pop group behind 'Dancing Queen'
Queen | Their guitarist built his own guitar with his father | Their singer was born in Zanzibar | They stole the show at Live Aid in 1985 | 'Bohemian Rhapsody' | Freddie Mercury was the singer
Madonna | Her surname is Ciccone | She played Eva Perón in Evita | She kissed Britney Spears at the 2003 VMAs | 'Like a Virgin' and 'Vogue' | She is called the Queen of Pop
Wolfgang Amadeus Mozart;Mozart | His middle name means 'loved by God' | He wrote The Magic Flute | He was born in Salzburg | He toured Europe as a child prodigy | He composed Eine kleine Nachtmusik
Ludwig van Beethoven;Beethoven | He was born in Bonn | He went deaf | He wrote 'Für Elise' | His Ninth Symphony includes 'Ode to Joy' | His Fifth Symphony opens da-da-da-dum
Edvard Grieg;Grieg | He lived at Troldhaugen | He wrote music for Ibsen's Peer Gynt | His only piano concerto is in A minor | He was from Bergen | He wrote 'In the Hall of the Mountain King'
a-ha;aha | They sang the Bond theme 'The Living Daylights' | Morten Harket is their singer | Their biggest hit had a pencil-sketch music video | They are from Norway | 'Take On Me'
Taylor Swift;Taylor | Her first label was Big Machine | She re-recorded her early albums | The Eras Tour became the highest-grossing tour ever | 'Shake It Off' | Her fans are called Swifties
Bob Marley;Marley | He was born in Nine Mile, Jamaica | His band was The Wailers | He survived an assassination attempt in 1976 | 'No Woman, No Cry' | He was a reggae legend
Beyoncé;Beyonce | Her surname is Knowles | She was in Destiny's Child | Her husband is Jay-Z | 'Single Ladies' | She is called Queen Bey
Eminem;Slim Shady | His real name is Marshall Mathers | He grew up in Detroit | He starred in 8 Mile | 'Lose Yourself' won an Oscar | His alter ego is Slim Shady
Nirvana | They formed in Aberdeen, Washington | Their singer died in 1994 | The cover of Nevermind shows a baby in a pool | 'Smells Like Teen Spirit' | Kurt Cobain's grunge band
Bob Dylan;Dylan | His real name is Robert Zimmerman | He went electric at Newport in 1965 | He won the Nobel Prize in Literature | 'Like a Rolling Stone' | 'Blowin' in the Wind'
David Bowie;Bowie | His eyes looked different colours after a fight | He played the Goblin King in Labyrinth | His alter ego was Ziggy Stardust | 'Space Oddity' | 'Heroes' and 'Let's Dance'
Johann Sebastian Bach;Bach | He had 20 children | He worked at St Thomas Church in Leipzig | He wrote the Brandenburg Concertos | He wrote the Toccata and Fugue in D minor | He was a German baroque composer
Adele | Her surname is Adkins | She grew up in Tottenham | Her albums are named after her age | She sang the Bond theme 'Skyfall' | 'Rolling in the Deep' and 'Hello'
Kygo | His real name is Kyrre Gørvell-Dahll | He made 'tropical house' popular | He played at the closing ceremony of the Rio Olympics | He remixed Whitney Houston's 'Higher Love' | He is a Norwegian DJ
Ed Sheeran;Sheeran | He grew up in Suffolk | He appeared in Game of Thrones | His albums are named after maths symbols | 'Shape of You' | A ginger singer-songwriter with a loop pedal
The Rolling Stones;Rolling Stones | They were named after a Muddy Waters song | Their logo is a mouth sticking its tongue out | Keith Richards plays guitar | '(I Can't Get No) Satisfaction' | Mick Jagger is the singer
Frank Sinatra;Sinatra | He won an Oscar for From Here to Eternity | He led the Rat Pack | He was called Ol' Blue Eyes | 'Fly Me to the Moon' | 'My Way' and 'New York, New York'
Whitney Houston;Whitney | Her mother Cissy was a gospel singer | Dionne Warwick was her cousin | She starred in The Bodyguard | 'I Wanna Dance with Somebody' | 'I Will Always Love You'
`,
  ),
  createClueTopic(
    'food',
    'Mystery food',
    'food',
    'What food is this?',
    `
Pizza | Its classic version is named after a queen | It comes from Naples | Pepperoni is the favourite topping in the US | It is baked in a wood-fired oven | Flat dough with tomato and mozzarella
Sushi | It began as a way to preserve fish in fermented rice | Its rice is seasoned with vinegar | Nigiri and maki are kinds of it | It is eaten with soy sauce and wasabi | Japanese rice with raw fish
Croissant | Its shape may come from the Austrian kipferl | It is made by folding butter into dough again and again | Its name means 'crescent' | It is eaten for breakfast | A flaky French pastry
Paella | It is named after the pan it is cooked in | Its crispy bottom is called socarrat | Saffron makes it yellow | It comes from Valencia | A Spanish rice dish
Hamburger;Burger | It may be named after a German city | The Big Mac is one | It is served in a bun | It is a patty of minced beef | Fast food served with fries
Taco | Al pastor is a kind inspired by Lebanese shawarma | Its tortilla is made from corn | Tuesday is its day | It is folded and filled | A Mexican street food
Fårikål;Farikal | It has its own day in late September | It is made with mutton and cabbage | Whole black peppercorns go in it | It was voted Norway's national dish | Norwegian lamb and cabbage stew
Brunost;Brown cheese;Geitost | It is made from whey | Its colour comes from caramelised milk sugar | A lorry carrying it burned in a tunnel in 2013 | It is sliced with a cheese slicer | Norwegian brown cheese
Chocolate | The Aztecs drank it as a bitter drink | It comes from the beans of a tree | Most of it is grown in West Africa | Belgium and Switzerland are famous for it | It comes as dark, milk or white
Coffee | Legend says a goat herder found it | Its beans are really the seeds of a cherry | Ethiopia is its birthplace | It contains caffeine | Espresso and latte are kinds of it
Guacamole | Its name comes from the Aztec language Nahuatl | Lime juice stops it going brown | It often contains onion, coriander and tomato | It is served with tortilla chips | It is made from mashed avocado
Hummus | Lebanon and Israel competed to make the biggest bowl | Its name is Arabic for 'chickpea' | It contains tahini | It is eaten with pita bread | A chickpea dip
Kimchi | It is traditionally fermented in clay jars | It comes with almost every meal in Korea | It is spicy and red | Napa cabbage is its main ingredient | Korean fermented cabbage
Pho | Its name may come from the French pot-au-feu | Its broth simmers for hours with star anise | It is often eaten for breakfast | It is served with rice noodles | A Vietnamese noodle soup
Fish and chips | It was never rationed in Britain during World War II | It was traditionally wrapped in newspaper | It is served with mushy peas | Cod or haddock fried in batter | A British takeaway classic
Waffle;Waffles | Its name comes from a word for honeycomb | The Norwegian kind is heart-shaped | Belgium has two famous kinds | It is cooked in an iron | A batter cake with a grid pattern
Ramen | It was developed in Japan from Chinese noodles | Its instant version was invented in 1958 | Tonkotsu is a pork bone broth kind | It is often topped with a soft egg | A Japanese noodle soup
Lasagne;Lasagna | It is layered with béchamel and ragù | It is made with flat sheets of pasta | It is baked in the oven | Garfield loves it | An Italian layered pasta dish
Baguette | France set its traditional recipe in law in 1993 | UNESCO listed the craft of making it in 2022 | It is about 65 cm long | Its name means 'wand' | A long, thin French bread
Pretzel | Its shape is said to be arms crossed in prayer | It is dipped in lye before baking | It is popular at Oktoberfest | It is twisted into a knot | A German baked snack
Popcorn | It pops when water in the kernel turns to steam | People in the Americas ate it thousands of years ago | It is a kind of maize | It is sold at cinemas | Salted or buttered, it puffs up in the pan
`,
  ),
  createClueTopic(
    'elements',
    'Mystery elements',
    'science',
    'Which element is this?',
    `
Oxygen | Scheele and Priestley discovered it | Its atomic number is 8 | Ozone is made of it | It makes up about 21% of the air | We need it to breathe
Gold | Its symbol comes from the Latin 'aurum' | It never rusts | Its atomic number is 79 | Olympic winners get a medal of it | A precious yellow metal
Helium | It was found in the Sun before it was found on Earth | It is the second lightest element | It makes your voice squeaky | It fills party balloons | Its symbol is He
Iron | Earth's core is mostly it | Its symbol is Fe | Your blood needs it to carry oxygen | Steel is mostly it | It rusts
Carbon | Its isotope carbon-14 is used for dating | Diamonds are made of it | Pencil graphite is made of it | All known life is based on it | Its symbol is C
Hydrogen | It is the most common element in the universe | The Hindenburg airship was filled with it | Its atomic number is 1 | It is the lightest element | Water has two of it for each oxygen
Silver | Its symbol Ag comes from the Latin 'argentum' | It conducts electricity better than any other metal | A country is named after it | Second place at the Olympics gets it | A shiny grey precious metal
Uranium | It is named after a planet | Its isotope 235 is used in nuclear reactors | Its atomic number is 92 | It was used in the Hiroshima bomb | A radioactive fuel for nuclear power
Sodium | Its symbol Na comes from 'natrium' | It reacts violently with water | It is a metal soft enough to cut with a knife | It made old street lights glow yellow | Table salt is it plus chlorine
Neon | Its name is Greek for 'new' | It is a noble gas | It glows red-orange in a tube | Las Vegas signs use it | Glowing advertising signs are named after it
Calcium | Its symbol is Ca | Limestone and chalk contain it | Milk is a good source | It makes bones and teeth strong | Your skeleton needs it
Mercury | Its symbol Hg comes from 'hydrargyrum' | It was used in old thermometers | It was called quicksilver | It is the only metal that is liquid at room temperature | It shares its name with a planet
Copper | Its name comes from the island of Cyprus | The Statue of Liberty is covered in it | It turns green when it weathers | Electrical wires are made of it | A reddish-brown metal
Aluminium;Aluminum | It was once more valuable than gold | It is the most common metal in Earth's crust | It is made from bauxite | Drinks cans and kitchen foil are made of it | Its symbol is Al
Lead | Its symbol Pb comes from 'plumbum' | The Romans made water pipes from it | It was once added to petrol | It shields against X-rays | A heavy, soft, poisonous grey metal
Nitrogen | Daniel Rutherford discovered it in 1772 | Its liquid form boils at −196 °C | Plants need it from fertiliser | Its symbol is N | It makes up most of the air
Chlorine | It was used as a poison gas in World War I | It is a yellow-green gas | Its symbol is Cl | Table salt is sodium and this | It keeps swimming pools clean
Silicon | It is the second most common element in Earth's crust | Its symbol is Si | Sand is mostly its oxide | Computer chips are made from it | A valley in California is named after it
Plutonium | Its atomic number is 94 | It is named after a dwarf planet | It was used in the Nagasaki bomb | Doc Brown's DeLorean ran on it | A radioactive element used in nuclear weapons
Tin | Its symbol Sn comes from 'stannum' | Mixed with copper it makes bronze | The Wizard of Oz has a woodman made of it | Food cans were once made from it | A soft, silvery metal
`,
  ),
  createClueTopic(
    'inventions',
    'Mystery inventions',
    'science',
    'What invention is this?',
    `
Telephone;Phone | Elisha Gray filed a patent the same day | The first words were 'Mr. Watson, come here' | Alexander Graham Bell patented it in 1876 | Old ones had a rotary dial | You call people with it
Printing press | It used movable metal type | Gutenberg built it around 1450 | The first big book it made was a Bible | It helped spread the Reformation | It prints text onto paper in bulk
Light bulb;Lightbulb | Its filament was once made of carbonised bamboo | Edison and Swan both worked on it | LEDs have replaced most of the old kind | It glows when you switch it on | It lights up a room
Telescope | It was first patented in the Netherlands in 1608 | Galileo improved it | Hubble is one in space | It makes distant things look close | Astronomers look at stars with it
Internet | It began as ARPANET | It switched to TCP/IP in 1983 | Tim Berners-Lee built the Web on top of it | You surf it | A network connecting the world's computers
Aeroplane;Airplane;Plane | Its first powered flight lasted 12 seconds | It first flew at Kitty Hawk in 1903 | The Wright brothers built it | Jumbo jets are big ones | It flies people between countries
Wheel | One of the oldest known, about 5,000 years old, was found in Slovenia | Potters used it before carts did | It turns on an axle | Cars have four | A round thing that rolls
Penicillin | It was discovered in 1928 | It came from mould on a petri dish | Alexander Fleming discovered it | It was mass-produced during World War II | The first true antibiotic
Dynamite | Its inventor's fortune funds famous prizes | It makes nitroglycerin safer to handle | Alfred Nobel invented it in 1867 | It is used in mining and demolition | Sticks of explosive with a fuse
Steam engine | Thomas Newcomen built an early one in 1712 | James Watt greatly improved it | It powered the Industrial Revolution | Locomotives ran on it | It runs on boiling water
Paper clip;Paperclip | A Norwegian is often wrongly credited with inventing it | Norwegians wore it as a protest symbol in World War II | The most common design is called the Gem | Microsoft's assistant Clippy was one | A bent wire that holds sheets together
Zip;Zipper | It was first called a 'clasp locker' | Its name came from an advert for rubber boots | YKK makes about half of them | Jeans have one in the fly | It closes jackets with interlocking teeth
Vaccine;Vaccination | Edward Jenner tested it with cowpox in 1796 | Its name comes from the Latin word for cow | It trains your immune system | mRNA versions were used against COVID-19 | You get it as a jab
Television;TV | John Logie Baird showed a working one in 1926 | Philo Farnsworth built an all-electronic version | Old ones had cathode ray tubes | You change its channels with a remote | You watch programmes on it
Bicycle;Bike | Its first version, the 'running machine', had no pedals | Karl Drais built it in 1817 | The penny-farthing was an early kind | The Tour de France is raced on it | It has two wheels and pedals
Radio | Marconi sent a signal across the Atlantic with it in 1901 | Tesla's patents were key to it | The Titanic used it to call for help | It has FM and AM bands | You listen to stations on it
Camera | The oldest surviving photograph was taken with one in the 1820s | Kodak's slogan was 'You press the button, we do the rest' | Polaroid made instant ones | Phones have them built in | It takes photos
Compass | It was first used in China | It has a magnetised needle | Sailors navigated with it | Orienteers carry one | It points north
`,
  ),
  createClueTopic(
    'norway',
    'Mystery Norway',
    'geography',
    'Which place in Norway is this?',
    `
Lofoten | Its main airport is at Leknes | Reine is one of its villages | Stockfish has been dried here for centuries | It is an island group in Nordland | Red fishing cabins under sharp peaks
Svalbard | A global seed vault is here | Its main town is Longyearbyen | There are more polar bears than people | It lies halfway between the mainland and the North Pole | An Arctic island group
Geirangerfjord;Geirangerfjorden;Geiranger | The Seven Sisters waterfall is here | It is on UNESCO's list together with Nærøyfjord | It is in Møre og Romsdal | Cruise ships fill it in summer | Norway's most famous fjord
Preikestolen;Pulpit Rock | It is 604 metres above the fjord | It was in Mission: Impossible – Fallout | It overlooks Lysefjorden | Its name means 'the pulpit' | A flat-topped cliff near Stavanger
Nordkapp;North Cape | It is on the island of Magerøya | A globe monument stands here | It is often called the northernmost point of Europe | You can see the midnight sun here | Norway's famous northern cape
Tromsø;Tromso | It is called the Paris of the North | Its Arctic Cathedral looks like an iceberg | Its football club is TIL | It is a hub for northern lights tourism | It is the biggest city in Northern Norway
Røros;Roros | It was a copper mining town for 333 years | It is one of the coldest towns in Norway | It is on UNESCO's World Heritage list | Its old wooden houses are well kept | A mining town in Trøndelag
Lillehammer | The Maihaugen open-air museum is here | It lies at the north end of Mjøsa | Its ski jump is called Lysgårdsbakken | It is an Olympic town in Innlandet | It hosted the 1994 Winter Olympics
Stavanger | Its cathedral is the oldest in Norway | Its old town has around 170 white wooden houses | Viking FK plays here | Preikestolen is nearby | It is Norway's oil capital
Kristiansand | Christian IV founded it in 1641 | Its grid-planned centre is called Kvadraturen | Its zoo has a Cardamom Town | Ferries to Denmark leave from here | It is the biggest city in Southern Norway
Ålesund;Alesund | A fire destroyed it in 1904 | It is a fishing town in Møre og Romsdal | Fjellstua looks down over it | It was rebuilt in Art Nouveau style | Famous for its Jugendstil buildings
Bodø;Bodo | It was a European Capital of Culture in 2024 | Saltstraumen is nearby | Ferries to Lofoten leave from here | Its football club plays in yellow | Glimt is its football club
Hardangervidda | Hardangerjøkulen is on its edge | The Bergen Line crosses it | Wild reindeer roam here | It is a national park | It is Europe's largest high mountain plateau
Jotunheimen | The Besseggen ridge is here | It is a national park in Innlandet and Vestland | Its name means 'home of the giants' | Norway's highest mountains are here | Galdhøpiggen is here
Mjøsa;Mjosa | It is about 450 metres deep | The paddle steamer Skibladner sails on it | Hamar, Gjøvik and Lillehammer lie on it | It is Norway's largest lake | The big lake north of Oslo
Trolltunga | It looks down on Ringedalsvatnet | The hike starts near Odda | The hike is about 27 km there and back | It juts out 700 metres above a lake | Its name means 'the troll's tongue'
Atlantic Ocean Road;Atlanterhavsveien | It opened in 1989 | It links Averøy with the mainland | It is about 8 km long | The Storseisundet bridge looks like it ends in mid-air | A road hopping across islets on the west coast
Holmenkollen | Its first ski jumping contest was in 1892 | It has the world's oldest ski museum | Its jump was rebuilt for the 2011 World Championships | It looks down over Oslo | Oslo's famous ski jump
Bryggen | It was an office of the Hanseatic League | Its wooden houses have burned many times | It is on UNESCO's World Heritage list | It faces the Vågen harbour | Bergen's colourful wharf
Vigeland Park;Vigelandsparken;Vigelandsparken | Its monolith has 121 figures | A statue of an angry little boy is famous | It has more than 200 sculptures by one artist | It is part of Frogner Park | Oslo's sculpture park
`,
  ),
];
