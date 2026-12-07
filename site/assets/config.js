// Everything you edit day to day lives here.
// Links: set a public https URL to show a resource. Null keeps it unavailable.
// Do not link a private repository.
window.VITAGENT = {
  // Shown in the footer. Leave null to hide the contact line.
  contact: "gengyuanmax@gmail.com",

  links: {
    "gym.code": "https://github.com/VITAgent/SurgAgent",
    "bench.paper": "https://arxiv.org/abs/2611.11437",
    "bench.code": "https://github.com/VITAgent/SurgAgent",
    "bench.viewer": null,
    "wiki.code": "https://github.com/VITAgent/SurgAgent",
    "agent.code": "https://github.com/VITAgent/SurgAgent",
    "evolve.paper": null
  },

  // Shown at the top of the home page and in the footer.
  // logo: path to the official "With funding from the" BMFTR mark, supplied by the project agency (DLR-PT);
  // it must sit on white. Leave null to show the funder as text. code: the funding reference (Förderkennzeichen).
  funding: {
    program: "Software Campus",
    programUrl: "https://softwarecampus.de/",
    funder: "BMFTR",
    funderName: "German Federal Ministry of Research, Technology and Space",
    amount: "€115,000",
    lead: { name: "Gengyuan Zhang", url: "https://gengyuanmax.github.io/", org: "LMU Munich" },
    partner: "ZEISS",
    code: null,
    logo: null
  },

  // Newest first. Keep each line short.
  news: [
    { date: "2026.11.08", text: "Our preprint, How to \"train\" a surgeon?, is now available on arXiv.", resource: "bench.paper", label: "Read the preprint" },
    { date: "2026.11", text: "How to \"train\" a surgeon? accepted to NeurIPS 2026, Evaluations and Datasets Track." },
    { date: "2026.11", text: "VITAgent site launched." }
  ]

  // Team and institutions live in team.js.
};
