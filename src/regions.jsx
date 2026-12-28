import React, { useEffect, useId, useState } from 'react'
import { api } from './api.js'
import { Icon } from './icons.jsx'

const regionCache = new Map()
const manual = 'manual'

function useOptions(path) {
  const [result, setResult] = useState({ path: null, items: [], error: false })
  useEffect(() => {
    if (!path) return undefined
    let current = true
    let request = regionCache.get(path)
    if (!request) {
      request = api(path).catch((error) => { regionCache.delete(path); throw error })
      regionCache.set(path, request)
    }
    request.then((items) => { if (current) setResult({ path, items, error: false }) })
      .catch(() => { if (current) setResult({ path, items: [], error: true }) })
    return () => { current = false }
  }, [path])
  return result.path === path ? result : { items: [], loading: Boolean(path), error: false }
}

function RegionField({ label, value, text, options, onSelect, onText, canType, optional, blocked }) {
  const id = useId()
  return <div className="region-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={(event) => onSelect(event.target.value)} disabled={blocked}>
      <option value="">{options.loading ? 'Yükleniyor…' : optional ? 'Tümü / seçilmedi' : 'Seç'}</option>
      {options.items.map((item) => <option value={item.id} key={item.id}>{item.name}{item.village ? ' (köy)' : ''}</option>)}
      {canType && <option value={manual}>Elle gir</option>}
    </select>
    {value === manual && <input aria-label={`${label} elle giriş`} value={text} onChange={(event) => onText(event.target.value)} maxLength={label === 'Mahalle / köy' ? 80 : 60} required />}
  </div>
}

export function ResidenceFields({ provinceId, districtId, onSelect, disabled }) {
  const provinces = useOptions('regions')
  const districts = useOptions(provinceId ? `regions?province=${provinceId}` : '')
  return <div className="region-picker residence-picker">
    <RegionField label="Yaşadığın il" value={provinceId ?? ''} options={provinces} optional blocked={disabled}
      onSelect={(value) => onSelect({ provinceId: value ? Number(value) : null, districtId: null })} />
    <RegionField label="Yaşadığın ilçe" value={districtId ?? ''} options={districts} optional blocked={disabled || !provinceId}
      onSelect={(value) => onSelect({ provinceId, districtId: value ? Number(value) : null })} />
    {(provinces.error || districts.error) && <p className="form-error" role="status">Yerleşim listesi yüklenemedi.</p>}
  </div>
}

export function RegionPicker({ onChange, mode = 'publish' }) {
  const [values, setValues] = useState({ province: '', district: '', neighborhood: '' })
  const [names, setNames] = useState({ province: '', district: '', neighborhood: '' })
  const provinces = useOptions('regions')
  const districts = useOptions(values.province && values.province !== manual ? `regions?province=${values.province}` : '')
  const neighborhoods = useOptions(values.district && values.district !== manual ? `regions?district=${values.district}` : '')
  const publish = mode === 'publish'

  function select(key, value, items) {
    const next = { ...values, [key]: value }
    const labels = { ...names, [key]: items.find((item) => String(item.id) === value)?.name || '' }
    if (key === 'province') {
      next.district = value === manual ? manual : ''
      labels.district = ''
    }
    if (key !== 'neighborhood') {
      next.neighborhood = ''
      labels.neighborhood = ''
    }
    setValues(next)
    setNames(labels)
    onChange(labels)
  }

  function type(key, value) {
    const labels = { ...names, [key]: value }
    setNames(labels)
    onChange(labels)
  }

  return <div className="region-picker">
    {([['province', 'İl', provinces, false], ['district', 'İlçe', districts, !values.province], ['neighborhood', 'Mahalle / köy', neighborhoods, !values.district]]).map(([key, label, options, blocked]) =>
      <RegionField key={key} label={label} value={values[key]} text={names[key]} options={options}
        canType={publish} optional={!publish || key === 'neighborhood'} blocked={blocked}
        onSelect={(value) => select(key, value, options.items)} onText={(value) => type(key, value)} />)}
    {(provinces.error || districts.error || neighborhoods.error) && <p className="form-error" role="status"><Icon name="pin" size={15} />{publish ? 'Konum listesi yüklenemedi. Yer adını elle yazabilirsin.' : 'Konum listesi yüklenemedi. Arama kutusuyla devam edebilirsin.'}</p>}
  </div>
}
