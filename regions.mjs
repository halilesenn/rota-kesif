import { readFile } from 'node:fs/promises'

const dataFile = new URL('./location-data/turkiye.json', import.meta.url)
let dataPromise
const order = new Intl.Collator('tr')
const options = (items) => items.map(({ id, name, village }) => ({ id, name, ...(village && { village }) }))
  .sort((a, b) => order.compare(a.name, b.name))

export async function regionOptions(url) {
  dataPromise ||= readFile(dataFile, 'utf8').then(JSON.parse).catch((error) => {
    dataPromise = undefined
    throw error
  })
  const data = await dataPromise
  const district = url.searchParams.get('district')
  const province = url.searchParams.get('province')
  if (district !== null) return /^\d{1,8}$/.test(district) ? options(data.localities[district] || []) : []
  if (province !== null) return /^\d{1,2}$/.test(province) ? options(data.districts.filter((item) => String(item.provinceId) === province)) : []
  return options(data.provinces)
}
