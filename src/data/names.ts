/**
 * Eigene Namen der Einheiten je Land, in der Landessprache und mit Bedeutung.
 * Alle erfunden: Keine Bezeichnungen echter Waffen, Fahrzeuge oder Hersteller, damit das Spiel verkauft werden darf.
 */
import type { CountryType } from './countries';
import type { UnitType } from './units';

/** Was die Einheit ist. Steht klein unter dem Namen, damit man sie bei jedem Land sofort erkennt. */
export const ROLES: Partial<Record<UnitType, string>> = {
  fuchs: 'Spähwagen', bulle: 'Kampfpanzer', koloss: 'Großpanzer', haubitze: 'Artillerie', hagel: 'Raketenwerfer', stachel: 'Flugabwehr', taifun: 'Großwerfer', kuppel: 'Fernabwehr', spaeher: 'Aufklärungsdrohne',
  transporter: 'Transporter', falke: 'Hubschrauber', adler: 'Kampfheli', lastenheli: 'Transportheli', sperber: 'Jäger', habicht: 'Bomber',
};

type Names = Partial<Record<UnitType, readonly [name: string, meaning: string]>>;

export const NAMES: Partial<Record<CountryType, Names>> = {
  usa: {
    fuchs: ['Roadrunner', 'Rennkuckuck'], bulle: ['Ironside', 'Eisenseite'], koloss: ['Colossus', 'Koloss'], haubitze: ['Longarm', 'langer Arm'], hagel: ['Thunderhead', 'Gewitterwolke'],
    stachel: ['Skywatch', 'Himmelswacht'], taifun: ['Hammerfall', 'Hammerschlag'], kuppel: ['Highwatch', 'Hochwacht'], spaeher: ['Longsight', 'Weitblick'], transporter: ['Packmule', 'Lastesel'], falke: ['Prairie Hawk', 'Präriehabicht'], adler: ['Nightfang', 'Nachtzahn'],
    lastenheli: ['Skylifter', 'Himmelslift'], sperber: ['Silverwing', 'Silberschwinge'], habicht: ['Stormhawk', 'Sturmhabicht'],
  },
  china: {
    fuchs: ['Tu Lang', 'Erdwolf'], bulle: ['Tie Niu', 'Eisenochse'], koloss: ['Da Shan', 'großer Berg'], haubitze: ['Lei Gu', 'Donnertrommel'], hagel: ['Huo Yu', 'Feuerregen'],
    stachel: ['Tian Dun', 'Himmelsschild'], taifun: ['Long Zhua', 'Drachenklaue'], kuppel: ['Tian Mu', 'Himmelsvorhang'], spaeher: ['Tian Yan', 'Himmelsauge'], transporter: ['Shi Gui', 'Steinschildkröte'], falke: ['Qing Ting', 'Libelle'], adler: ['Ye Xiao', 'Nachteule'],
    lastenheli: ['Yun He', 'Wolkenkranich'], sperber: ['Bai Yan', 'weiße Schwalbe'], habicht: ['Chi Yun', 'rote Wolke'],
  },
  grf: {
    fuchs: ['Staubteufel', 'kleiner Wirbelsturm'], bulle: ['Schrottbulle', 'aus allem geschweißt'], koloss: ['Rostfaust', 'schlägt trotzdem zu'], haubitze: ['Steinwerfer', 'wirft weit'], hagel: ['Zornregen', 'acht Rohre Wut'],
    stachel: ['Dornbusch', 'sticht nach oben'], taifun: ['Altlast', 'aus vergessenen Lagern'], kuppel: ['Altes Auge', 'sieht noch gut'], spaeher: ['Bastelvogel', 'aus der Garage'], transporter: ['Dorfbus', 'fuhr früher zur Schule'], falke: ['Krähe', 'laut, aber fliegt'], adler: ['Geier', 'kreist über dem Feld'],
    lastenheli: ['Packesel', 'trägt alles'], sperber: ['Drosselwind', 'schnell weg'], habicht: ['Rußflügel', 'zieht eine Fahne'],
  },
  tuerkei: {
    fuchs: ['Çakal', 'Schakal'], bulle: ['Bozkır', 'Steppe'], koloss: ['Kayabaşı', 'Felsgipfel'], haubitze: ['Gümbür', 'Donnergrollen'], hagel: ['Dolu', 'Hagel'],
    stachel: ['Diken', 'Dorn'], taifun: ['Alaz', 'Lohe'], kuppel: ['Gökkubbe', 'Himmelskuppel'], spaeher: ['Gözcü', 'Wächter'], transporter: ['Katır', 'Maultier'], falke: ['Yusufçuk', 'Libelle'], adler: ['Baykuş', 'Eule'],
    lastenheli: ['Leylek', 'Storch'], sperber: ['Sığırcık', 'Star'], habicht: ['Karabulut', 'dunkle Wolke'],
  },
  russland: {
    fuchs: ['Lissiza', 'Füchsin'], bulle: ['Byk', 'Bulle'], koloss: ['Skala', 'Fels'], haubitze: ['Raskat', 'Donnerhall'], hagel: ['Liwen', 'Platzregen'],
    stachel: ['Josch', 'Igel'], taifun: ['Burjan', 'Steppenkraut'], kuppel: ['Kolokol', 'Glocke'], spaeher: ['Wostrik', 'Mauersegler'], transporter: ['Los', 'Elch'], falke: ['Strekosa', 'Libelle'], adler: ['Filin', 'Uhu'],
    lastenheli: ['Aist', 'Storch'], sperber: ['Strisch', 'Mauersegler'], habicht: ['Tutscha', 'Gewitterwolke'],
  },
  europa: {
    fuchs: ['Vagabond', 'Landstreicher'], bulle: ['Aurochs', 'Auerochse'], koloss: ['Zyklop', 'einäugiger Riese'], haubitze: ['Fanfare', 'kündigt sich an'], hagel: ['Nordwind', 'kalt und stetig'],
    stachel: ['Distel', 'sticht nach oben'], taifun: ['Fallwind', 'kommt von oben'], kuppel: ['Himmelszelt', 'spannt sich über alles'], spaeher: ['Weitblick', 'sieht bis zum Horizont'], transporter: ['Ardenner', 'Kaltblutpferd'], falke: ['Libelle', 'steht in der Luft'], adler: ['Nachtigall', 'jagt im Dunkeln'],
    lastenheli: ['Kranich', 'trägt weit'], sperber: ['Alpensegler', 'schneller Vogel'], habicht: ['Kolkrabe', 'großer Rabe'],
  },
  arabien: {
    fuchs: ['Dhib', 'Wolf'], bulle: ['Jabal', 'Berg'], koloss: ['Qalaa', 'Festung'], haubitze: ['Sada', 'Echo'], hagel: ['Matar', 'Regen'],
    stachel: ['Qunfudh', 'Igel'], taifun: ['Habub', 'Sandsturm'], kuppel: ['Sakf', 'Dach'], spaeher: ['Ain', 'Auge'], transporter: ['Jamal', 'Kamel'], falke: ['Yaasub', 'Libelle'], adler: ['Buma', 'Eule'],
    lastenheli: ['Laqlaq', 'Storch'], sperber: ['Sunun', 'Schwalbe'], habicht: ['Ghurab', 'Rabe'],
  },
  indien: {
    fuchs: ['Siyaar', 'Schakal'], bulle: ['Bhainsa', 'Büffel'], koloss: ['Parvat', 'Berg'], haubitze: ['Gunj', 'Widerhall'], hagel: ['Varsha', 'Regen'],
    stachel: ['Kaanta', 'Dorn'], taifun: ['Aandhi', 'Sturm'], kuppel: ['Chhatri', 'Schirm'], spaeher: ['Drishti', 'Blick'], transporter: ['Khachchar', 'Maultier'], falke: ['Patanga', 'Falter'], adler: ['Ulluk', 'Eule'],
    lastenheli: ['Bagula', 'Reiher'], sperber: ['Neelkanth', 'Blauracke'], habicht: ['Megha', 'Wolke'],
  },
  pakistan: {
    fuchs: ['Lomri', 'Fuchs'], bulle: ['Chattan', 'Fels'], koloss: ['Pahaar', 'Berg'], haubitze: ['Goonj', 'Echo'], hagel: ['Barish', 'Regen'],
    stachel: ['Khaar', 'Dorn'], taifun: ['Jhakkar', 'Sturmwind'], kuppel: ['Saiban', 'Schutzdach'], spaeher: ['Nigah', 'Blick'], transporter: ['Oont', 'Kamel'], falke: ['Titli', 'Schmetterling'], adler: ['Ullu', 'Eule'],
    lastenheli: ['Bagla', 'Reiher'], sperber: ['Hudhud', 'Wiedehopf'], habicht: ['Badal', 'Wolke'],
  },
  japan: {
    fuchs: ['Tanuki', 'Marderhund'], bulle: ['Iwao', 'großer Fels'], koloss: ['Oyama', 'großer Berg'], haubitze: ['Todoroki', 'Donnerhall'], hagel: ['Arare', 'Graupel'],
    stachel: ['Harinezumi', 'Igel'], taifun: ['Nowaki', 'Herbststurm'], kuppel: ['Tengai', 'Himmelsdach'], spaeher: ['Tobi', 'Milan'], transporter: ['Kame', 'Schildkröte'], falke: ['Tombo', 'Libelle'], adler: ['Fukurou', 'Eule'],
    lastenheli: ['Sagi', 'Reiher'], sperber: ['Tsubame', 'Schwalbe'], habicht: ['Kumo', 'Wolke'],
  },
  afrika: {
    fuchs: ['Mbweha', 'Schakal'], bulle: ['Mwamba', 'Fels'], koloss: ['Kiboko', 'Nilpferd'], haubitze: ['Ngoma', 'Trommel'], hagel: ['Mvua', 'Regen'],
    stachel: ['Nungu', 'Stachelschwein'], taifun: ['Dhoruba', 'Sturm'], kuppel: ['Paa', 'Dach'], spaeher: ['Jicho', 'Auge'], transporter: ['Punda', 'Esel'], falke: ['Kipepeo', 'Schmetterling'], adler: ['Bundi', 'Eule'],
    lastenheli: ['Korongo', 'Kranich'], sperber: ['Chiriku', 'Fink'], habicht: ['Wingu', 'Wolke'],
  },
  suedamerika: {
    fuchs: ['Zorrito', 'Füchslein'], bulle: ['Quebracho', 'Hartholzbaum'], koloss: ['Cordillera', 'Gebirgskette'], haubitze: ['Bombo', 'große Trommel'], hagel: ['Aguacero', 'Wolkenbruch'],
    stachel: ['Cardón', 'Riesenkaktus'], taifun: ['Pampero', 'Pampawind'], kuppel: ['Techo', 'Dach'], spaeher: ['Vigía', 'Ausguck'], transporter: ['Llama', 'Lama'], falke: ['Colibrí', 'Kolibri'], adler: ['Lechuza', 'Schleiereule'],
    lastenheli: ['Garza', 'Reiher'], sperber: ['Golondrina', 'Schwalbe'], habicht: ['Nubarrón', 'Gewitterwolke'],
  },
};
