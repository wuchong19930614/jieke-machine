export const HOME_SEO = {
  title: 'Snack and Produce Processing Equipment | JIEKE',
  description: 'Explore JIEKE equipment for spicy snacks, fruit and vegetable processing, garlic preparation and food drying. Tell us about your project.',
}

export const HOME_HERO = {
  title: 'Processing Equipment for Snacks, Fruits and Vegetables',
  subtitle: 'Compare spicy snack lines, fruit and vegetable processing systems, and food drying equipment.',
  description: 'Tell us what you process, the finished product you need and your target output. We can help you choose a single machine or plan a complete line.',
  quote: 'Request a Quote',
  products: 'Compare Production Lines',
}

export const HOME_PRODUCT_COPY = new Map([
  ['spicy-bar-production-line', {
    image: 'latiao' as const, title: 'Latiao Production Line',
    summary: 'Turn wheat dough into seasoned latiao strips. Choose the forming and cutting steps to suit your snack shape.',
    process: 'Dough preparation, extrusion, cutting and seasoning',
    application: 'Spicy snack manufacturers planning a new line or adding a product format',
  }],
  ['3123', {
    image: 'produce' as const, title: 'Fruit & Vegetable Processing Line',
    summary: 'Prepare fresh produce for packing, freezing or further processing. Select washing and cutting stages to suit the crop.',
    process: 'Sorting, washing, trimming or cutting and dewatering',
    application: 'Fresh-cut produce, prepared ingredients and pre-processing before freezing or packing',
  }],
  ['123', {
    image: 'garlic' as const, title: 'Garlic Processing Line',
    summary: 'Separate garlic bulbs into cloves and remove the skins for packing or further processing.',
    process: 'Bulb separation, peeling, sorting and washing as required',
    application: 'Garlic packers and processors supplying prepared cloves or garlic ingredients',
  }],
  ['food-drying-production-line', {
    image: 'drying' as const, title: 'Food Drying Production Line',
    summary: 'Plan drying for fruit, vegetables or herbs based on the starting moisture and the finish you need.',
    process: 'Material preparation, loading, controlled drying and unloading',
    application: 'Producers of dried vegetables, fruits and herbal ingredients',
  }],
  ['tornado-cutting-machine', {
    image: 'cutter' as const, title: 'Tornado Cutting Machine',
    summary: 'Shred vegetables for cooking or further processing. Tell us which vegetables you use and the cut you need.',
    process: 'Cut raw produce to the shape needed for the next processing step',
    application: 'Vegetable preparation before cooking or further processing',
  }],
])

// Application links resolve against the visible catalog, never a planned URL.
export const HOME_MEDIA = [
  { key: 'factory', title: 'Factory Overview', label: '工厂概览', video: false },
  { key: 'machining', title: 'Mechanical Processing', label: '机械加工', video: false },
  { key: 'fabrication', title: 'Welding and Fabrication', label: '焊接与制造', video: false },
  { key: 'assembly', title: 'Equipment Assembly', label: '设备装配', video: false },
  { key: 'configuration', title: 'Production Line Configuration', label: '产线配置', video: false },
  { key: 'factoryVideo', title: 'Factory Video', label: '工厂视频', video: true },
  { key: 'inspection', title: 'Quality Control', label: '质量控制', video: false },
  { key: 'testing', title: 'Equipment Testing', label: '设备测试', video: false },
  { key: 'supportVideo', title: 'Equipment Support Video', label: '技术服务视频', video: true },
] as const

export const HOME_SERVICES = [
  { icon: 'clipboard-list', name: 'Quality Control', description: 'Review assemblies and key components against the agreed equipment configuration.', asset: 'inspection' },
  { icon: 'settings', name: 'Equipment Testing', description: 'Check key equipment functions before dispatch and discuss material trials as part of the project.', asset: 'testing' },
  { icon: 'wrench', name: 'Installation Support', description: 'Coordinate equipment layout and commissioning guidance based on the site and project scope.' },
  { icon: 'settings', name: 'Technical Support', description: 'Get guidance on machine operation, setup adjustments and routine maintenance.', asset: 'supportVideo' },
  { icon: 'headset', name: 'After-Sales Service', description: 'Contact us about replacement parts, troubleshooting and ongoing equipment support.' },
] as const

// Approved company figures from JIEKE_Website_Content_V1.0 (HOME001).
// Older CMS rows predate the source field. Only these value/label pairs are pre-verified.
export const HOME_COMPANY_FIGURES = [
  { value: '20+', label: 'Countries & Regions' },
  { value: '10+', label: 'R&D Engineers' },
  { value: '300+', label: 'Enterprise Customers' },
]

type CompanyFigure = { value?: string | null; label?: string | null; source?: string | null }

// Compare formatting only. Keep the editor's wording and the original field index for rendering.
function figureLabelKey(label: string) {
  return label.replace(/[\u200B\uFEFF]/g, '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/ *& */g, '&')
}

export function homeCompanyFigures(rows?: CompanyFigure[] | null) {
  const configured = (rows ?? []).flatMap((row, index) => {
    const value = row.value?.trim()
    const label = row.label?.trim()
    if (!value || !label) return []
    const valueKey = value.replace(/[\u200B\uFEFF]/g, '').trim().replace(/\s+\+$/, '+')
    const labelKey = figureLabelKey(label)
    const approved = HOME_COMPANY_FIGURES.some((item) => item.value === valueKey && figureLabelKey(item.label) === labelKey)
    return approved || row.source?.trim() ? [{ value, label, index }] : []
  })
  return configured.length ? configured : HOME_COMPANY_FIGURES.map((item) => ({ ...item, index: null }))
}

export const HOME_FACTORY = {
  title: 'How We Configure Your Line',
  summary: 'Jetco Machinery designs and builds equipment for snack producers and produce processors. We match each processing step to your raw material, output requirements and available floor space. Our work includes fabrication, assembly and technical support.',
  button: 'About Jetco Machinery',
}

export const HOME_LINES = {
  title: 'Production Lines',
  subtitle: 'Choose a line by what you want to make, from seasoned snacks and prepared vegetables to peeled garlic and dried ingredients.',
  button: 'Learn More',
}

export const HOME_CASES = {
  kicker: 'Customer Cases',
  title: 'Customer Processing Projects',
  subtitle: 'Compare project requirements, equipment choices and factory layouts with your own plans.',
  allButton: 'View All Case Studies',
}

export const HOME_GUIDES = {
  title: 'Equipment Selection Guides',
  subtitle: 'Learn how to compare machines, plan processing steps and prepare a project brief.',
  button: 'View All Articles',
}

export const HOME_MACHINES = {
  title: 'Individual Machines',
  subtitle: 'Need just one processing step? Check how a standalone machine fits into your existing workflow.',
}

export const HOME_INQUIRY = {
  title: 'Request a Line or Machine Quote',
  text: 'Tell us what you process, the finished product, your target hourly output and the installation country. Include any space limits or existing machines.',
  buttonText: 'Request a Quote',
  whatsappText: 'Chat on WhatsApp',
}

// Photos from the public Jetco About, Products and Case Studies pages.
export const HOME_PHOTOS = {
  factory: 'Jetco factory building with the company sign above the entrance',
  conveyor: 'Blue conveyor belt in the equipment workshop',
  gate: 'Red sliding gate at the factory entrance',
  yard: 'Paved courtyard between workshop buildings',
  line: 'Stainless steel processing machine with a blue inclined conveyor',
  latiao: 'Seasoned latiao strips beside a snack processing diagram',
  cutter: 'Stainless steel cutting machine with a feed hopper in the workshop',
  garlic: 'Peeled garlic cloves',
  flakes: 'Dried garlic slices',
  meeting: 'Meeting table and chairs in the factory office',
}

export const HOME_DEFAULTS = {
  garlic: 'garlic', produce: 'conveyor', drying: 'flakes', latiao: 'latiao', cutter: 'cutter',
  factory: 'factory', machining: 'conveyor', fabrication: 'yard', assembly: 'cutter',
  configuration: 'line', factoryVideo: 'gate', inspection: 'conveyor', testing: 'line',
  supportVideo: 'meeting', project: 'line',
} as const satisfies Record<string, keyof typeof HOME_PHOTOS>

export const HERO_PHOTOS = ['cutter', 'factory', 'latiao', 'flakes'] as const
