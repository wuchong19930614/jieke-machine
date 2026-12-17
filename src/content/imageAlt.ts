// Verified against the public images. Match the exact Blob object, never a reusable
// media record, product, slide number or basename. A replacement gets a new object key.
const store = 'https://yadakycgrq8fw9is.public.blob.vercel-storage.com/media/'
const reviewed = new Map<string, [description: string, obsolete?: string]>([
  ['dd762925-7cbb-4658-a8a9-242e6ef071fa/2.png',
    ['Jetco Intelligent Machinery company logo']],
  ['f510c20a-b995-455d-82ea-7b9a460ea10c/banner-公司介绍2.png',
    ['Yellow industrial robot arm on a factory floor']],
  ['f38933e8-db4d-40d4-a30a-e22643cc7474/首页banner.png',
    ['Seasoned latiao strips served on a white plate', 'Spicy Bar Production Line']],
  ['f5f0ed98-0955-41f3-97fc-17fb4849b8c2/banner净菜加工.png',
    ['Fresh tomatoes on the vine on a wooden table', 'Fresh-cut Vegetable Processing Line']],
  ['517e7841-33e4-48b7-8882-02a67ff99214/正门.jpg',
    ['Open red gate at the factory entrance']],
  ['3163ee13-d835-448d-bd92-d4480abc7084/微信图片_20260519104539_50_619-400x300-gajxIMb3ayi55956yusJcM65T44FHW.jpg',
    ['Stainless steel processing equipment with inclined blue conveyors']],
  ['2e322f23-5831-4901-bbf8-359947bea613/banner-公司介绍.png',
    ['Jetco Food Machinery sign above the factory entrance', 'Engineering Smarter Solutions for Food Processing']],
  ['e3fcfa4d-f11e-4586-8fb0-fd74e87cba54/展厅3-400x400-OUPF04FfiQ2oLlLrvXnemJf6n4Zrkq.jpg',
    ['Blue conveyor belt inside the equipment workshop']],
  ['a123cd8a-b53f-4611-930d-dbc3367b9989/正门-400x225-tNlAUG3DXO2y3vsijlmclvFkUsftpV.png',
    ['Factory entrance with a red sliding gate and overhead crane']],
  ['ac6e2192-e56c-4369-ad94-5e3c06f87fb8/大门-400x300-dOB3kOxNmFTXe0EMt6f5Acsp7qoIBd.png',
    ['Side view of the red factory gate and entrance sign']],
  ['ee6ff62f-843b-4bf2-ada6-169674c3928b/整体-400x300-5mTjsPLcFXQbkRJQfBKA77EIJNVdRy.png',
    ['Paved courtyard between two workshop buildings']],
  ['3589fd94-b996-412d-a434-b7561ca49a8e/电商产线-净菜加工2.png',
    ['Fruit and Vegetable Processing Line']],
  ['b0b674eb-3476-4714-b583-8d486ccec57d/大蒜生产线.png',
    ['Garlic Processing Line', 'Garlic Processing Production Line']],
  ['e625d559-e9df-4ea7-a74e-ab43aa223a39/净菜生产线.png',
    ['Fruits and Vegetables Production Line']],
  ['4aa3f43b-05a4-4271-87ba-485cd21ab0d1/电商产线-食品烘干-400x167-PY2lxWFmLCO02WZHV9j0XHti0eCr28.png',
    ['Food drying production line']],
  ['957263fc-3ebb-45df-a011-680b3e18c3f8/电商产线-辣条.png',
    ['Spicy Bar Production Line']],
  ['50e3f0bf-eced-45d4-8ad1-d42ce3284845/整体7.png',
    ['Tornado cutting machine']],
  ['da1daede-a56d-4e23-9559-c5f70ae43602/蒜蓉.png',
    ['Minced garlic in a wooden bowl with a whole garlic bulb', 'Garlic paste']],
  ['321b7cd8-0c02-46b2-8179-5d4e9359d532/大蒜生产线-400x267-CkAcR3TTrdVF8SElbigObg0sQnqFRA.png',
    ['Garlic processing line with conveyors and stainless steel machinery']],
  ['ffbef195-21e6-4436-aa09-79758795ce9f/会议室-400x533-lbFsh2sU9hGzwfL38YFV9c89ckIswJ.png',
    ['Conference table and black chairs in a meeting room']],
  ['17d9b7ca-7719-4133-941b-9c23e84164a4/电商产线-净菜加工-400x167-xGxQkTZw7EK66H3qf19OT9cmtrlH9H.png',
    ['Pre-cut vegetable processing line with conveyors and fresh produce']],
])

type Photo = { url?: string | null; alt?: string | null; usage?: string | null }

export function descriptiveAlt(text?: string | null) {
  const value = text?.trim()
  if (!value || !/[A-Za-z]/.test(value) || /^(?:https?:\/\/|data:)|\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(value)) return ''
  return value
}

function verifiedPhoto(url: string) {
  if (!url.startsWith(store)) return
  try {
    return reviewed.get(decodeURIComponent(url.slice(store.length).split(/[?#]/, 1)[0]))
  } catch {
    // A malformed or unknown path cannot be matched to a reviewed image.
    return undefined
  }
}

export function imageAlt(photo?: Photo | null, override?: string | null) {
  if (!photo || photo.usage === 'decorative' || photo.url?.endsWith('#decorative')) return ''
  const text = descriptiveAlt(override) || descriptiveAlt(photo.alt)
  const match = verifiedPhoto(photo.url ?? '')
  return match && (!text || text === match[1]) ? match[0] : text
}
