/** Lines are `brand|country code of its home country`. */
export const CAR_BRANDS: { brand: string; countryCode: string }[] = `
  Volvo|se
  Koenigsegg|se
  Saab|se
  BMW|de
  Audi|de
  Porsche|de
  Volkswagen|de
  Mercedes-Benz|de
  Opel|de
  Ferrari|it
  Fiat|it
  Lamborghini|it
  Maserati|it
  Alfa Romeo|it
  Lancia|it
  Pagani|it
  Renault|fr
  Peugeot|fr
  Citroën|fr
  Bugatti|fr
  Alpine|fr
  Jaguar|gb
  Land Rover|gb
  Aston Martin|gb
  Bentley|gb
  Rolls-Royce|gb
  McLaren|gb
  Lotus|gb
  Mini|gb
  Morgan|gb
  Škoda|cz
  Tatra|cz
  SEAT|es
  Cupra|es
  Dacia|ro
  Lada|ru
  Trabant|de
  Yugo|rs
  Think|no
  Rimac|hr
  Spyker|nl
  KTM|at
  Tesla|us
  Ford|us
  Chevrolet|us
  Cadillac|us
  Jeep|us
  Dodge|us
  Chrysler|us
  Buick|us
  Rivian|us
  Lucid|us
  Toyota|jp
  Honda|jp
  Nissan|jp
  Mazda|jp
  Subaru|jp
  Suzuki|jp
  Mitsubishi|jp
  Lexus|jp
  Hyundai|kr
  Kia|kr
  Genesis|kr
  BYD|cn
  NIO|cn
  Xpeng|cn
  Geely|cn
  Hongqi|cn
  Tata|in
  Mahindra|in
  Proton|my
  VinFast|vn
  Holden|au
  Togg|tr
`
  .trim()
  .split('\n')
  .map((line) => {
    const [brand, countryCode] = line.trim().split('|');
    return { brand, countryCode };
  });
