export const HOME_SEO = {
  title: 'Food Processing Machinery Manufacturer | Jetco Machinery',
  description: 'Jetco Machinery manufactures food processing lines and standalone equipment. Explore our production lines and request a configuration for your project.',
}

export const HOME_HERO = {
  title: 'Food Processing Machinery Manufacturer',
  subtitle: 'Industrial food processing equipment, from individual machines to complete lines.',
  description: 'Jetco Machinery designs and manufactures equipment for your raw material, finished product and target output.',
  quote: 'Request a Quote',
  products: 'Explore Products',
}

export const HOME_PRODUCT_COPY = new Map([
  ['spicy-bar-production-line', {
    image: 'latiao' as const, title: 'Latiao Production Line',
    summary: 'Configure equipment to make seasoned wheat-based latiao snacks in the shapes and sizes your product requires.',
    process: 'Dough preparation, extrusion, cutting and seasoning',
    application: 'Spicy snack manufacturers planning a new line or adding a product format',
  }],
  ['3123', {
    image: 'produce' as const, title: 'Fruit & Vegetable Processing Line',
    summary: 'Build a produce preparation line around the incoming crop, required cut and downstream production steps.',
    process: 'Sorting, washing, trimming or cutting and dewatering',
    application: 'Fresh-cut produce, prepared ingredients and pre-processing before freezing or packing',
  }],
  ['123', {
    image: 'garlic' as const, title: 'Garlic Processing Line',
    summary: 'Prepare garlic bulbs or cloves for sale as peeled garlic or for further processing.',
    process: 'Bulb separation, peeling, sorting and washing as required',
    application: 'Garlic packers and processors supplying prepared cloves or garlic ingredients',
  }],
  ['food-drying-production-line', {
    image: 'drying' as const, title: 'Food Drying Production Line',
    summary: 'Select a drying configuration around the material, initial moisture and finished product requirements.',
    process: 'Material preparation, loading, controlled drying and unloading',
    application: 'Producers of dried vegetables, fruits and herbal ingredients',
  }],
  ['tornado-cutting-machine', {
    image: 'cutter' as const, title: 'Tornado Cutting Machine',
    summary: 'A standalone machine for cutting vegetables for food preparation and further processing.',
    process: 'Cut raw produce to the shape needed for the next processing step',
    application: 'Vegetable preparation stations handling products such as potatoes and carrots',
  }],
])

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

export const HOME_FACTORY = {
  title: 'Food Machinery Manufacturing and Custom Configuration',
  summary: 'Jetco Machinery builds industrial food processing equipment and complete lines. We configure equipment around your raw material, target output, finished product and available space. Our work covers mechanical design, fabrication, assembly and technical support.',
  button: 'About Jetco Machinery',
}

export const HOME_LINES = {
  title: 'Food Processing Lines',
  subtitle: 'Compare four production lines by raw material, processing steps and finished product.',
  button: 'Learn More',
}

export const HOME_CASES = {
  kicker: 'Customer Cases',
  title: 'Customer Projects',
  subtitle: 'See how customers configured equipment for their raw materials, site conditions and production requirements.',
  allButton: 'View All Case Studies',
}

export const HOME_GUIDES = {
  title: 'Food Processing Guides',
  subtitle: 'Read practical guides on equipment selection, line planning and preparing a project brief.',
  button: 'View All Articles',
}

export const HOME_MACHINES = {
  title: 'Standalone Food Processing Equipment',
  subtitle: 'Choose a machine for a specific processing step based on your raw material and finished product.',
}

export const HOME_INQUIRY = {
  title: 'Get a Customized Solution',
  text: 'Share your raw material, desired finished product, target output and installation country so we can recommend a suitable configuration.',
  buttonText: 'Request a Quote',
  whatsappText: 'Chat on WhatsApp',
}

// Photos from the public Jetco About, Products and Case Studies pages.
export const HOME_PHOTOS = {
  factory: 'Jetco Food Machinery factory',
  conveyor: 'Conveyor in the equipment showroom',
  gate: 'Factory entrance',
  yard: 'Workshop courtyard',
  line: 'Stainless steel food processing equipment',
  latiao: 'Seasoned latiao snacks',
  cutter: 'Cutting machine in the workshop',
  garlic: 'Peeled garlic cloves',
  flakes: 'Dried garlic slices',
  meeting: 'Project meeting room',
}

export const HOME_DEFAULTS = {
  garlic: 'garlic', produce: 'conveyor', drying: 'flakes', latiao: 'latiao', cutter: 'cutter',
  factory: 'factory', machining: 'conveyor', fabrication: 'yard', assembly: 'cutter',
  configuration: 'line', factoryVideo: 'gate', inspection: 'conveyor', testing: 'line',
  supportVideo: 'meeting', project: 'line',
} as const satisfies Record<string, keyof typeof HOME_PHOTOS>

export const HERO_PHOTOS = ['cutter', 'factory', 'latiao', 'flakes'] as const
