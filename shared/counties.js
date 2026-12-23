const NAMES = "Mombasa,Kwale,Kilifi,Tana River,Lamu,Taita Taveta,Garissa,Wajir,Mandera,Marsabit,Isiolo,Meru,Tharaka Nithi,Embu,Kitui,Machakos,Makueni,Nyandarua,Nyeri,Kirinyaga,Murang'a,Kiambu,Turkana,West Pokot,Samburu,Trans Nzoia,Uasin Gishu,Elgeyo Marakwet,Nandi,Baringo,Laikipia,Nakuru,Narok,Kajiado,Kericho,Bomet,Kakamega,Vihiga,Bungoma,Busia,Siaya,Kisumu,Homa Bay,Migori,Kisii,Nyamira,Nairobi".split(',');

export const slugify = (s) => s.toLowerCase().replace(/'/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

export const COUNTIES = NAMES.map((name, i) => ({
  id: i + 1,
  code: String(i + 1).padStart(3, '0'),
  name,
  slug: slugify(name),
}));

export const countyById = (id) => COUNTIES[id - 1];
export const countyBySlug = (slug) => COUNTIES.find((c) => c.slug === slug);
