/**
 * Draws the country maps that are divided the way the COVID data is, for countries whose original
 * file was missing (China) or divided differently (Canada, Belgium, United Kingdom).
 *
 *   node scripts/build-country-maps.mjs <folder with the two GeoJSON files>
 *
 * Source: Natural Earth 1:10m, public domain, from
 * https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 *   ne_10m_admin_1_states_provinces.geojson, ne_10m_admin_0_map_units.geojson
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const folder = process.argv[2]

if (!folder) {
  throw new Error('Pass the folder that holds the Natural Earth files.')
}

const read = (file) => JSON.parse(readFileSync(path.join(folder, `${file}.geojson`), 'utf8')).features
const provinces = read('ne_10m_admin_1_states_provinces')
const mapUnits = read('ne_10m_admin_0_map_units')
const inCountry = (code) => provinces.filter((feature) => feature.properties.adm0_a3 === code)
const named = (features, getName) =>
  features.map((feature) => ({ name: getName(feature.properties), geometry: feature.geometry }))

// `parallels` and `meridian` set the Albers equal-area projection.
const maps = [
  {
    file: 'ChinaMap.svg',
    parallels: [25, 47],
    meridian: 105,
    shapes: [
      // The data has no row for the Paracel Islands.
      ...named(
        inCountry('CHN').filter((feature) => feature.properties.name !== 'Paracel Islands'),
        (properties) => properties.name_en
      ),
      ...named(inCountry('HKG'), () => 'Hong Kong'),
      ...named(inCountry('MAC'), () => 'Macau'),
    ],
  },
  {
    file: 'CanadaProvincesMap.svg',
    parallels: [50, 70],
    meridian: -96,
    shapes: named(inCountry('CAN'), (properties) => properties.name_en),
  },
  {
    file: 'BelgiumProvincesMap.svg',
    parallels: [49.8, 51.2],
    meridian: 4.4,
    shapes: named(inCountry('BEL'), (properties) => properties.name),
  },
  {
    file: 'UnitedKingdomNationsMap.svg',
    parallels: [51, 59],
    meridian: -3,
    shapes: named(
      mapUnits.filter((feature) =>
        ['England', 'Scotland', 'Wales', 'Northern Ireland'].includes(feature.properties.GEOUNIT)
      ),
      (properties) => properties.GEOUNIT
    ),
  },
]

const radians = (degrees) => (degrees * Math.PI) / 180

function albers([south, north], meridian) {
  const n = (Math.sin(radians(south)) + Math.sin(radians(north))) / 2
  const c = Math.cos(radians(south)) ** 2 + 2 * n * Math.sin(radians(south))

  return ([longitude, latitude]) => {
    const rho = Math.sqrt(c - 2 * n * Math.sin(radians(latitude))) / n
    const theta = n * radians(longitude - meridian)
    return [rho * Math.sin(theta), rho * Math.cos(theta)]
  }
}

/** Long straight borders (the 49th parallel) need points in between to follow the projection. */
function densify(ring) {
  return ring.flatMap((point, index) => {
    const next = ring[index + 1]

    if (!next) {
      return [point]
    }

    const steps = Math.ceil(Math.max(Math.abs(next[0] - point[0]), Math.abs(next[1] - point[1])))
    return Array.from({ length: Math.max(steps, 1) }, (_, step) => [
      point[0] + ((next[0] - point[0]) * step) / Math.max(steps, 1),
      point[1] + ((next[1] - point[1]) * step) / Math.max(steps, 1),
    ])
  })
}

for (const { file, parallels, meridian, shapes } of maps) {
  const project = albers(parallels, meridian)
  const byName = new Map()

  for (const { name, geometry } of shapes) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    const rings = polygons.flat().map((ring) => densify(ring).map(project))
    byName.set(name, [...(byName.get(name) ?? []), ...rings])
  }

  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of [...byName.values()].flat(2)) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }

  const scale = 1000 / Math.max(right - left, bottom - top)
  const drawRing = (ring) => {
    const points = ring
      .map(([x, y]) => `${((x - left) * scale).toFixed(1)} ${((y - top) * scale).toFixed(1)}`)
      .filter((point, index, all) => point !== all[index - 1])
    return points.length > 3 ? `M${points.join('L')}Z` : ''
  }
  const paths = [...byName].map(
    ([name, rings]) => `<path name="${name}" d="${rings.map(drawRing).join('')}"/>`
  )
  const size = `${Math.ceil((right - left) * scale)} ${Math.ceil((bottom - top) * scale)}`

  writeFileSync(
    path.join(import.meta.dirname, '../src/assets', file),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size}">\n${paths.join('\n')}\n</svg>\n`
  )
  console.log(`${file}: ${byName.size} regions, ${size}`)
}
