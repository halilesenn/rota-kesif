import { findProvinceDistrict } from './regions.mjs'

export function makeProfiles(db, RequestError) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      phone TEXT NOT NULL DEFAULT '', province_id INTEGER, district_id INTEGER
    );
  `)
  const get = db.prepare('SELECT phone, province_id AS provinceId, district_id AS districtId FROM user_profiles WHERE user_id = ?')
  const save = db.prepare(`
    INSERT INTO user_profiles (user_id, phone, province_id, district_id) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET phone = excluded.phone, province_id = excluded.province_id, district_id = excluded.district_id
  `)

  return {
    get(id) {
      return get.get(id) || { phone: '', provinceId: null, districtId: null }
    },
    save(id, { phone, provinceId, districtId }) {
      save.run(id, phone, provinceId, districtId)
    },
    async validate(body) {
      const raw = body.phone ?? ''
      if (typeof raw !== 'string' || raw.length > 32 || !/^[\d\s()+-]*$/.test(raw)) {
        throw new RequestError(400, 'Geçerli bir telefon numarası gir.')
      }
      let phone = raw.replace(/[\s()-]/g, '')
      if (/^0\d{10}$/.test(phone)) phone = `+90${phone.slice(1)}`
      else if (/^\d{10}$/.test(phone)) phone = `+90${phone}`
      if (phone && (!/^\+[1-9]\d{7,14}$/.test(phone) || (phone.startsWith('+90') && !/^\+90[1-9]\d{9}$/.test(phone)))) {
        throw new RequestError(400, 'Telefon numarasını ülke koduyla gir. Örn. +90 5XX XXX XX XX.')
      }
      const provinceId = body.provinceId == null || body.provinceId === '' ? null : body.provinceId
      const districtId = body.districtId == null || body.districtId === '' ? null : body.districtId
      if ((provinceId !== null || districtId !== null) &&
          (!Number.isInteger(provinceId) || !Number.isInteger(districtId) || !await findProvinceDistrict(provinceId, districtId))) {
        throw new RequestError(400, 'Yaşadığın ili ve o ile bağlı bir ilçeyi birlikte seç.')
      }
      return { phone, provinceId, districtId }
    },
  }
}
