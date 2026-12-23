// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Healthcare, Hospitals, Clinics,
// Medical Stores (Pharmacies) & Wholesale Medical Agencies Platform
//
// Covers all 195 countries with JCI / NABH / ISO 15189 / WHO GPP / WHO GDP
// accredited facilities, national drug & healthcare regulators (FDA/CMS, EMA,
// MHRA/CQC, CDSCO/NABH, PMDA, TGA, Health Canada, HSA, DHA, SFDA, ANVISA,
// SAHPRA, NMPA, etc.), local medical VAT/GST treatment, cold-chain (2-8°C)
// logistics, Rx prescription reference verification, and B2B wholesale MOQ
// bulk supply pricing settled atomically in GCC.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type HealthcareFacilityType =
  | "hospital"
  | "clinic"
  | "medical_store"
  | "wholesale_agency";

export type HealthcareCategoryId =
  | "hospital_care"
  | "clinic_consult"
  | "diagnostics_lab"
  | "pharmacy_rx"
  | "medical_devices"
  | "wholesale_bulk";

export type HealthcareFulfillmentMode =
  | "hospital_visit"
  | "clinic_appointment"
  | "pharmacy_pickup"
  | "home_delivery"
  | "wholesale_freight";

export interface HealthcareGroup {
  code: string;
  name: string;
  hqCountry: string;
  facilityTypes: HealthcareFacilityType[];
  specialty: string;
}

export interface HealthcareCategorySpec {
  id: HealthcareCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  facilityHint: HealthcareFacilityType;
}

export interface HealthcareItem {
  sku: string;
  name: string;
  category: HealthcareCategoryId;
  groupCode: string;
  groupName: string;
  packOrUnit: string;
  dosageOrSpec: string;
  regulatoryCode: string;
  accreditationStd: string;
  prescriptionRequired: boolean;
  coldChain: boolean;
  minQty: number;
  basePriceUsd: number;
  originNote: string;
}

export interface HealthcareAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perItem: boolean;
}

export interface HealthcareFacility {
  facilityId: string;
  groupCode: string;
  groupName: string;
  facilityName: string;
  facilityType: HealthcareFacilityType;
  city: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  regulatorStd: string;
  taxPct: number;
  deliveryFeeUsd: number;
  priceMultiplier: number;
  openHours: string;
  emergency24x7: boolean;
  coldChainCertified: boolean;
  isFlagship: boolean;
}

export interface HealthcareLineInput {
  sku: string;
  quantity: number;
}

export interface HealthcareAddonLineInput {
  sku: string;
  quantity: number;
}

export const HEALTHCARE_FACILITY_TYPES: {
  id: HealthcareFacilityType;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  { id: "hospital", label: "Hospitals & Trauma Centers", shortLabel: "Hospitals", description: "JCI / NABH multi-specialty & tertiary hospitals, 24×7 emergency & surgery" },
  { id: "clinic", label: "Clinics & Diagnostic Labs", shortLabel: "Clinics", description: "Outpatient consultations, specialist care, dental, maternal & ISO 15189 labs" },
  { id: "medical_store", label: "Medical Stores & Pharmacies", shortLabel: "Medical Stores", description: "WHO GPP retail pharmacies, Rx prescriptions, OTC & chronic-care medicines" },
  { id: "wholesale_agency", label: "Wholesale Medical Agencies", shortLabel: "Wholesale Agencies", description: "WHO GDP B2B bulk distributors, cold-chain vaccines & hospital supply crates" },
];

export const HEALTHCARE_CATEGORIES: HealthcareCategorySpec[] = [
  { id: "hospital_care", label: "Hospital Care & Packages", shortLabel: "Hospital Care", description: "Inpatient suites, day surgery, cardiac & full-body ICU/ward packages", facilityHint: "hospital" },
  { id: "clinic_consult", label: "Clinic & Doctor Visits", shortLabel: "Consultations", description: "General physician, specialist, pediatrics, telehealth & preventive checkups", facilityHint: "clinic" },
  { id: "diagnostics_lab", label: "Diagnostics & Imaging", shortLabel: "Lab & Scans", description: "Comprehensive blood panels, MRI, CT scan, ultrasound & PCR screening", facilityHint: "clinic" },
  { id: "pharmacy_rx", label: "Pharmacy & Medicines", shortLabel: "Medicines", description: "Prescription generics, branded Rx, OTC relief, vitamins & chronic refills", facilityHint: "medical_store" },
  { id: "medical_devices", label: "Medical Devices & Care", shortLabel: "Devices", description: "BP monitors, glucometers, pulse oximeters, nebulizers & mobility aids", facilityHint: "medical_store" },
  { id: "wholesale_bulk", label: "Wholesale & Bulk Agencies", shortLabel: "Wholesale Bulk", description: "Case-lot medicines, surgical PPE, IV fluids, diagnostic kits & cold-chain crates", facilityHint: "wholesale_agency" },
];

export const HEALTHCARE_GROUPS: HealthcareGroup[] = [
  { code: "MAYO", name: "Mayo Clinic Global Care", hqCountry: "US", facilityTypes: ["hospital", "clinic"], specialty: "Tertiary Academic Hospital & Oncology" },
  { code: "CLEV", name: "Cleveland Clinic International", hqCountry: "US", facilityTypes: ["hospital", "clinic"], specialty: "Cardiology, Neurology & Transplant" },
  { code: "APOL", name: "Apollo Hospitals & Pharmacy", hqCountry: "IN", facilityTypes: ["hospital", "clinic", "medical_store"], specialty: "Multi-Specialty Hospitals & 24×7 Pharmacies" },
  { code: "FORT", name: "Fortis Healthcare Network", hqCountry: "IN", facilityTypes: ["hospital", "clinic"], specialty: "Cardiac, Ortho & Diagnostic Care" },
  { code: "IHHG", name: "IHH Healthcare (Gleneagles/Pantai)", hqCountry: "MY", facilityTypes: ["hospital", "clinic"], specialty: "Asia-Pacific & Europe Tertiary Network" },
  { code: "BUMR", name: "Bumrungrad International", hqCountry: "TH", facilityTypes: ["hospital", "clinic"], specialty: "JCI Medical Travel & Preventive Health" },
  { code: "MCLI", name: "Mediclinic International", hqCountry: "ZA", facilityTypes: ["hospital", "clinic", "medical_store"], specialty: "Hospital & Outpatient Care (EU/MEA/AF)" },
  { code: "RAMS", name: "Ramsay Health Care", hqCountry: "AU", facilityTypes: ["hospital", "clinic"], specialty: "Private Acute Hospitals & Day Surgery" },
  { code: "CHAR", name: "Charité Partner Network", hqCountry: "DE", facilityTypes: ["hospital", "clinic"], specialty: "European University Medical Excellence" },
  { code: "RAFF", name: "Raffles Medical Group", hqCountry: "SG", facilityTypes: ["hospital", "clinic", "medical_store"], specialty: "Integrated Hospital, Clinic & Pharmacy" },
  { code: "BUPA", name: "Bupa Global Clinics", hqCountry: "GB", facilityTypes: ["clinic", "hospital"], specialty: "Outpatient Health Screening & Primary Care" },
  { code: "QUES", name: "Quest Diagnostics Global", hqCountry: "US", facilityTypes: ["clinic"], specialty: "ISO 15189 Clinical Labs & Imaging" },
  { code: "CVSP", name: "CVS Health Pharmacy", hqCountry: "US", facilityTypes: ["medical_store", "clinic"], specialty: "Retail Pharmacy & MinuteClinic Care" },
  { code: "WLGR", name: "Walgreens Boots Alliance", hqCountry: "GB", facilityTypes: ["medical_store"], specialty: "International Retail Medical Stores" },
  { code: "MEDP", name: "MedPlus & Global Chemists", hqCountry: "IN", facilityTypes: ["medical_store"], specialty: "Value Generic & Chronic Care Pharmacy" },
  { code: "PHAR", name: "Guardian & Unity Pharmacy", hqCountry: "SG", facilityTypes: ["medical_store"], specialty: "WHO GPP Community Pharmacies" },
  { code: "MCKS", name: "McKesson Medical Wholesale", hqCountry: "US", facilityTypes: ["wholesale_agency"], specialty: "Hospital Bulk Supply & GDP Distribution" },
  { code: "CENC", name: "Cencora (AmerisourceBergen)", hqCountry: "US", facilityTypes: ["wholesale_agency"], specialty: "Cold-Chain Biologics & Specialty Wholesale" },
  { code: "CARD", name: "Cardinal Health Agency", hqCountry: "US", facilityTypes: ["wholesale_agency"], specialty: "Surgical Kits, PPE & Diagnostics Bulk" },
  { code: "MEDL", name: "Medline Industries Global", hqCountry: "US", facilityTypes: ["wholesale_agency"], specialty: "ICU Consumables & Sterile Hospital Packs" },
  { code: "ZUEL", name: "Zuellig Pharma Wholesale", hqCountry: "SG", facilityTypes: ["wholesale_agency"], specialty: "Pan-Asia Cold-Chain & Vaccine Agency" },
  { code: "SINO", name: "Sinopharm Global Distribution", hqCountry: "CN", facilityTypes: ["wholesale_agency", "medical_store"], specialty: "Bulk Generics, APIs & Medical Logistics" },
  { code: "CIPL", name: "Cipla Global Medical Supply", hqCountry: "IN", facilityTypes: ["wholesale_agency"], specialty: "Essential Medicines & Respiratory Wholesale" },
  { code: "ROCH", name: "Roche Diagnostics Supply Hub", hqCountry: "CH", facilityTypes: ["wholesale_agency", "clinic"], specialty: "Lab Reagents, PCR & Clinical Analyzers" },
];

export const HEALTHCARE_ITEMS: HealthcareItem[] = [
  // Hospital Care (5)
  { sku: "HLT-HSP-EXEC", name: "Executive Full-Body Hospital Screening", category: "hospital_care", groupCode: "BUMR", groupName: "Bumrungrad International", packOrUnit: "1-day inpatient/daycare package", dosageOrSpec: "Cardiac echo, MRI brain, lab 80+ biomarkers & consult", regulatoryCode: "ICD-10 Z00.00", accreditationStd: "JCI Accredited", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 490, originNote: "International medical concierge desk" },
  { sku: "HLT-HSP-CARD", name: "Cardiac Catheterization & Workup Deposit", category: "hospital_care", groupCode: "CLEV", groupName: "Cleveland Clinic International", packOrUnit: "Hospital care voucher", dosageOrSpec: "ECG, angiogram assessment, cardiologist review", regulatoryCode: "CPT 93458", accreditationStd: "JCI / ISO 9001", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 1150, originNote: "Pre-authorized surgical ward credit" },
  { sku: "HLT-HSP-MATR", name: "Maternity & Prenatal Hospital Package", category: "hospital_care", groupCode: "APOL", groupName: "Apollo Hospitals & Pharmacy", packOrUnit: "Private suite 3-day care credit", dosageOrSpec: "Obstetrician care, fetal scan & newborn screening", regulatoryCode: "ICD-10 Z34.9", accreditationStd: "NABH / JCI", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 890, originNote: "Includes private recovery room" },
  { sku: "HLT-HSP-EMRG", name: "24×7 Emergency Room & Trauma Triage Deposit", category: "hospital_care", groupCode: "IHHG", groupName: "IHH Healthcare (Gleneagles/Pantai)", packOrUnit: "Emergency credit voucher", dosageOrSpec: "Immediate ER assessment, stabilization & basic imaging", regulatoryCode: "CPT 99284", accreditationStd: "JCI Emergency", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 260, originNote: "Direct international hospital desk" },
  { sku: "HLT-HSP-ORTH", name: "Orthopedic Day-Surgery & Rehab Package", category: "hospital_care", groupCode: "RAMS", groupName: "Ramsay Health Care", packOrUnit: "Procedure deposit", dosageOrSpec: "Orthopedic consult, X-ray/MRI & 4 physio sessions", regulatoryCode: "ICD-10 M25.5", accreditationStd: "ISO 9001 / JCI", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 640, originNote: "Includes post-op discharge summary" },

  // Clinic Consultations (5)
  { sku: "HLT-CLN-GP01", name: "General Physician Outpatient Consultation", category: "clinic_consult", groupCode: "BUPA", groupName: "Bupa Global Clinics", packOrUnit: "30-min in-clinic or telehealth", dosageOrSpec: "Vitals check, e-prescription & follow-up note", regulatoryCode: "CPT 99213", accreditationStd: "CQC / ISO 9001", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 38, originNote: "Same-day appointment slots" },
  { sku: "HLT-CLN-SPEC", name: "Specialist Consultation (Cardio / Neuro / Endo)", category: "clinic_consult", groupCode: "MAYO", groupName: "Mayo Clinic Global Care", packOrUnit: "45-min specialist session", dosageOrSpec: "Second opinion, chart review & care plan", regulatoryCode: "CPT 99244", accreditationStd: "JCI Outpatient", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 95, originNote: "Multilingual physician matching" },
  { sku: "HLT-CLN-PEDI", name: "Pediatric Wellness & Immunization Visit", category: "clinic_consult", groupCode: "RAFF", groupName: "Raffles Medical Group", packOrUnit: "Clinic visit + record booklet", dosageOrSpec: "Growth chart, developmental check & WHO schedule", regulatoryCode: "ICD-10 Z00.12", accreditationStd: "HSA Licensed", prescriptionRequired: false, coldChain: true, minQty: 1, basePriceUsd: 52, originNote: "Cold-chain pediatric vaccines available" },
  { sku: "HLT-CLN-DENT", name: "Dental Hygiene, Scaling & Digital X-Ray", category: "clinic_consult", groupCode: "MCLI", groupName: "Mediclinic International", packOrUnit: "60-min dental suite visit", dosageOrSpec: "Ultrasonic scaling, polishing & panoramic X-ray", regulatoryCode: "CDT D1110", accreditationStd: "ISO 13485", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 68, originNote: "Modern digital radiography" },
  { sku: "HLT-CLN-TELE", name: "24×7 International Telemedicine Pass (3 Visits)", category: "clinic_consult", groupCode: "FORT", groupName: "Fortis Healthcare Network", packOrUnit: "90-day multi-visit pass", dosageOrSpec: "Encrypted video consults across 195 timezones", regulatoryCode: "CPT 99442", accreditationStd: "HIPAA / GDPR", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 49, originNote: "Instant digital prescription PDF" },

  // Diagnostics & Lab (5)
  { sku: "HLT-LAB-CBC1", name: "Comprehensive Wellness Blood Panel (62 Tests)", category: "diagnostics_lab", groupCode: "QUES", groupName: "Quest Diagnostics Global", packOrUnit: "Home phlebotomy or lab visit", dosageOrSpec: "CBC, HbA1c, lipid, liver, kidney, thyroid & Vit D/B12", regulatoryCode: "LOINC 24323-8", accreditationStd: "ISO 15189 / CAP", prescriptionRequired: false, coldChain: true, minQty: 1, basePriceUsd: 58, originNote: "Verified digital report in 12–24 hrs" },
  { sku: "HLT-LAB-MRI1", name: "3-Tesla MRI Diagnostic Scan (Single Region)", category: "diagnostics_lab", groupCode: "CHAR", groupName: "Charité Partner Network", packOrUnit: "Imaging slot + radiologist report", dosageOrSpec: "High-field non-invasive MRI with DICOM portal link", regulatoryCode: "CPT 70551", accreditationStd: "ISO 15189 / CE", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 245, originNote: "Consultant radiologist sign-off" },
  { sku: "HLT-LAB-CT01", name: "Low-Dose Chest / Abdominal CT Scan", category: "diagnostics_lab", groupCode: "APOL", groupName: "Apollo Hospitals & Pharmacy", packOrUnit: "CT slot + report", dosageOrSpec: "64/128-slice low-radiation helical scan", regulatoryCode: "CPT 71250", accreditationStd: "NABH / ISO", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 145, originNote: "Same-day emergency reporting" },
  { sku: "HLT-LAB-PCR1", name: "Multiplex Respiratory & Travel PCR Panel", category: "diagnostics_lab", groupCode: "ROCH", groupName: "Roche Diagnostics Supply Hub", packOrUnit: "Swab + QR travel certificate", dosageOrSpec: "RT-PCR covering Influenza A/B, RSV & travel clearance", regulatoryCode: "LOINC 94500-6", accreditationStd: "ISO 15189", prescriptionRequired: false, coldChain: true, minQty: 1, basePriceUsd: 42, originNote: "Passport-linked QR certificate" },
  { sku: "HLT-LAB-GENO", name: "Preventive Genetic & Metabolic Risk Screen", category: "diagnostics_lab", groupCode: "QUES", groupName: "Quest Diagnostics Global", packOrUnit: "Mail-in or clinic kit", dosageOrSpec: "Cardiometabolic & pharmacogenomic profile", regulatoryCode: "CPT 81400", accreditationStd: "CLIA / CAP", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 185, originNote: "Confidential encrypted lab report" },

  // Retail Medical Store / Pharmacy (5)
  { sku: "HLT-RX-CHRN", name: "Chronic-Care Monthly Refill Pack (BP / Diabetes)", category: "pharmacy_rx", groupCode: "CVSP", groupName: "CVS Health Pharmacy", packOrUnit: "30-day blister pack", dosageOrSpec: "Generic WHO Essential Medicines formulation", regulatoryCode: "ATC A10B / C09", accreditationStd: "WHO GPP / FDA", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 22, originNote: "Licensed pharmacist verification" },
  { sku: "HLT-RX-ANTI", name: "Broad-Spectrum Antibiotic Course (Prescription)", category: "pharmacy_rx", groupCode: "WLGR", groupName: "Walgreens Boots Alliance", packOrUnit: "10-day sealed course", dosageOrSpec: "Pharmacy-dispensed oral blister course", regulatoryCode: "ATC J01CR", accreditationStd: "WHO GPP / MHRA", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 14, originNote: "Requires valid doctor Rx reference" },
  { sku: "HLT-RX-FIRST", name: "International Family First-Aid & OTC Kit", category: "pharmacy_rx", groupCode: "MEDP", groupName: "MedPlus & Global Chemists", packOrUnit: "42-piece sealed travel kit", dosageOrSpec: "Antiseptics, sterile gauze, ORS, bandages & pain relief", regulatoryCode: "HS 3006.50", accreditationStd: "WHO GPP / CE", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 18, originNote: "No prescription required (OTC)" },
  { sku: "HLT-RX-VITM", name: "Clinical Multivitamin, D3 + Zinc 90-Day Supply", category: "pharmacy_rx", groupCode: "PHAR", groupName: "Guardian & Unity Pharmacy", packOrUnit: "Bottle of 90 vegan capsules", dosageOrSpec: "USP/BP grade immunity & bone support formula", regulatoryCode: "ATC A11AA", accreditationStd: "GMP / USP", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 16, originNote: "Batch-verified expiry >= 18 mo" },
  { sku: "HLT-RX-INSU", name: "Cold-Chain Insulin / Biologic Pen Refill", category: "pharmacy_rx", groupCode: "CVSP", groupName: "CVS Health Pharmacy", packOrUnit: "Pack of 5 prefilled pens", dosageOrSpec: "Maintained continuously at 2–8°C with sensor", regulatoryCode: "ATC A10AE", accreditationStd: "WHO GDP / 2-8°C", prescriptionRequired: true, coldChain: true, minQty: 1, basePriceUsd: 78, originNote: "Insulated gel-pack handover" },

  // Medical Devices & Equipment (5)
  { sku: "HLT-DEV-BPM1", name: "Clinical Upper-Arm Digital BP Monitor", category: "medical_devices", groupCode: "MEDP", groupName: "MedPlus & Global Chemists", packOrUnit: "Unit + wide cuff + adapter", dosageOrSpec: "AFib detection, 2-user memory, ±3 mmHg accuracy", regulatoryCode: "HS 9018.90", accreditationStd: "CE / FDA 510(k)", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 48, originNote: "2-year calibration warranty" },
  { sku: "HLT-DEV-GLUC", name: "Smart Glucometer + 100 Test Strips Bundle", category: "medical_devices", groupCode: "WLGR", groupName: "Walgreens Boots Alliance", packOrUnit: "Meter, lancets & 100 strips", dosageOrSpec: "5-second ISO 15197 reading with Bluetooth log", regulatoryCode: "HS 9027.89", accreditationStd: "ISO 15197 / CE", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 34, originNote: "Sealed calibration batch" },
  { sku: "HLT-DEV-OXIM", name: "Hospital-Grade Fingertip Pulse Oximeter", category: "medical_devices", groupCode: "PHAR", groupName: "Guardian & Unity Pharmacy", packOrUnit: "OLED unit + lanyard + case", dosageOrSpec: "SpO₂, pulse rate & perfusion index display", regulatoryCode: "HS 9018.19", accreditationStd: "FDA / CE Class IIa", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 24, originNote: "Clinic-calibrated sensor" },
  { sku: "HLT-DEV-NEBL", name: "Ultrasonic Mesh Nebulizer (Adult & Pediatric)", category: "medical_devices", groupCode: "CIPL", groupName: "Cipla Global Medical Supply", packOrUnit: "Portable unit + 2 masks", dosageOrSpec: "Quiet <25dB fine-mist respiratory aerosol", regulatoryCode: "HS 9019.20", accreditationStd: "ISO 13485 / CE", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 46, originNote: "USB-C rechargeable travel case" },
  { sku: "HLT-DEV-WHLC", name: "Lightweight Aluminum Folding Wheelchair", category: "medical_devices", groupCode: "MEDL", groupName: "Medline Industries Global", packOrUnit: "1 assembled chair", dosageOrSpec: "120 kg capacity, quick-release wheels, anti-tip", regulatoryCode: "HS 8713.10", accreditationStd: "ISO 7176 / CE", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 215, originNote: "Free home setup verification" },

  // Wholesale Medical Agencies / B2B Bulk (5)
  { sku: "HLT-WHS-GENB", name: "Wholesale Essential Generics Case (100 Packs)", category: "wholesale_bulk", groupCode: "MCKS", groupName: "McKesson Medical Wholesale", packOrUnit: "Sealed master carton (100×30 tabs)", dosageOrSpec: "Batch CoA, GS1 barcode & serialized GTIN", regulatoryCode: "HS 3004.90", accreditationStd: "WHO GDP / cGMP", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 390, originNote: "B2B agency/clinic wholesale rate" },
  { sku: "HLT-WHS-PPE1", name: "Hospital PPE & Surgical Mask Bulk Pallet", category: "wholesale_bulk", groupCode: "CARD", groupName: "Cardinal Health Agency", packOrUnit: "Case of 2,000 masks + 1,000 nitrile gloves", dosageOrSpec: "ASTM Level 3 / EN 14683 Type IIR sterile lot", regulatoryCode: "HS 6307.90", accreditationStd: "ISO 13485 / CE", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 225, originNote: "Ready for hospital/pharmacy stock" },
  { sku: "HLT-WHS-IVFL", name: "Sterile Saline / IV Fluid Wholesale Crate", category: "wholesale_bulk", groupCode: "MEDL", groupName: "Medline Industries Global", packOrUnit: "Crate of 48 × 500 ml bags", dosageOrSpec: "USP 0.9% NaCl pyrogen-free medical grade", regulatoryCode: "HS 3004.90", accreditationStd: "cGMP / WHO GDP", prescriptionRequired: true, coldChain: false, minQty: 1, basePriceUsd: 165, originNote: "Includes Certificate of Analysis" },
  { sku: "HLT-WHS-VACC", name: "Cold-Chain Vaccine & Biologic Shipper (2–8°C)", category: "wholesale_bulk", groupCode: "ZUEL", groupName: "Zuellig Pharma Wholesale", packOrUnit: "Validated thermal box (50 doses)", dosageOrSpec: "Active GPS temp logger, WHO PQS shipper", regulatoryCode: "HS 3002.41", accreditationStd: "WHO PQS / GDP", prescriptionRequired: true, coldChain: true, minQty: 1, basePriceUsd: 680, originNote: "Export customs & cold-chain manifest" },
  { sku: "HLT-WHS-RDTK", name: "Rapid Diagnostic Test Kits Bulk Box (500 Tests)", category: "wholesale_bulk", groupCode: "SINO", groupName: "Sinopharm Global Distribution", packOrUnit: "10 boxes × 50 lateral-flow cassettes", dosageOrSpec: "Multilingual IFU, lot-traceable expiration", regulatoryCode: "HS 3822.19", accreditationStd: "CE-IVD / WHO EUL", prescriptionRequired: false, coldChain: false, minQty: 1, basePriceUsd: 440, originNote: "Wholesale clinics, NGOs & agencies" },
];

export const HEALTHCARE_ADDONS: HealthcareAddon[] = [
  { sku: "ADD-COLDCHAIN", name: "Express Cold-Chain Courier (2–8°C Logger)", unitLabel: "per order", basePriceUsd: 18, perItem: false },
  { sku: "ADD-FASTLAB", name: "Priority Stat Report & Physician Call", unitLabel: "per order", basePriceUsd: 15, perItem: false },
  { sku: "ADD-INTERP", name: "Medical Interpreter & Visa Letter", unitLabel: "per order", basePriceUsd: 29, perItem: false },
  { sku: "ADD-PHARMCOUN", name: "Pharmacist Interaction Review", unitLabel: "per item", basePriceUsd: 6, perItem: true },
  { sku: "ADD-GDPCERT", name: "Signed WHO GDP / CoA Export Pack", unitLabel: "per order", basePriceUsd: 35, perItem: false },
  { sku: "ADD-INSURRIDER", name: "Emergency Medical Evacuation Rider", unitLabel: "per order", basePriceUsd: 24, perItem: false },
];

const REGULATOR_BY_COUNTRY: Record<string, { std: string; taxPct: number; mult: number; fee: number }> = {
  US: { std: "FDA / CMS / JCI / WHO GDP", taxPct: 0, mult: 1.25, fee: 12 },
  CA: { std: "Health Canada / Accreditation CA", taxPct: 0, mult: 1.15, fee: 11 },
  GB: { std: "MHRA / CQC / NHS Partner", taxPct: 0, mult: 1.12, fee: 9 },
  DE: { std: "BfArM / EMA / ISO 15189", taxPct: 7, mult: 1.1, fee: 10 },
  FR: { std: "ANSM / EMA / HAS", taxPct: 2.1, mult: 1.08, fee: 10 },
  CH: { std: "Swissmedic / ISO 13485", taxPct: 2.6, mult: 1.32, fee: 14 },
  IN: { std: "CDSCO / NABH / NABL / GDP", taxPct: 5, mult: 0.58, fee: 4 },
  SG: { std: "HSA / JCI / WHO GDP", taxPct: 9, mult: 1.12, fee: 8 },
  AE: { std: "DHA / DoH / JCI / MOHAP", taxPct: 0, mult: 1.14, fee: 9 },
  SA: { std: "SFDA / CBAHI / JCI", taxPct: 0, mult: 1.06, fee: 8 },
  JP: { std: "PMDA / MHLW / ISO 15189", taxPct: 8, mult: 1.1, fee: 10 },
  AU: { std: "TGA / ACHS / WHO GDP", taxPct: 0, mult: 1.14, fee: 11 },
  KR: { std: "MFDS / KOIHA / JCI", taxPct: 10, mult: 1.02, fee: 8 },
  CN: { std: "NMPA / cGMP / GSP", taxPct: 3, mult: 0.72, fee: 5 },
  BR: { std: "ANVISA / ONA / GDP", taxPct: 4, mult: 0.78, fee: 7 },
  ZA: { std: "SAHPRA / COHSASA", taxPct: 15, mult: 0.74, fee: 6 },
  TH: { std: "Thai FDA / JCI", taxPct: 0, mult: 0.68, fee: 5 },
  MY: { std: "NPRA / MSQH / JCI", taxPct: 0, mult: 0.72, fee: 5 },
};

function regionalFallback(region: string): { std: string; taxPct: number; mult: number; fee: number } {
  const r = region.toLowerCase();
  if (r.includes("europe")) return { std: "EMA / National MoH / WHO GDP", taxPct: 5, mult: 1.02, fee: 9 };
  if (r.includes("north america")) return { std: "PAHO / National MoH / GDP", taxPct: 4, mult: 0.96, fee: 9 };
  if (r.includes("south america")) return { std: "PAHO / ANVISA-Aligned / GDP", taxPct: 5, mult: 0.78, fee: 7 };
  if (r.includes("oceania")) return { std: "TGA-Aligned / MoH / GDP", taxPct: 5, mult: 1.05, fee: 10 };
  if (r.includes("africa")) return { std: "AMA / WHO GPP & GDP", taxPct: 5, mult: 0.66, fee: 6 };
  return { std: "National MoH / WHO JCI & GDP", taxPct: 5, mult: 0.76, fee: 6 };
}

const FLAGSHIP_HUBS: {
  code: string;
  city: string;
  groupCode: string;
  type: HealthcareFacilityType;
  label: string;
}[] = [
  { code: "IN", city: "New Delhi", groupCode: "APOL", type: "hospital", label: "Indraprastha Hospital & Trauma Hub" },
  { code: "IN", city: "Mumbai", groupCode: "MEDP", type: "medical_store", label: "Bandra 24×7 Medical Store" },
  { code: "IN", city: "Hyderabad", groupCode: "CIPL", type: "wholesale_agency", label: "Deccan GDP Wholesale Agency" },
  { code: "US", city: "Rochester", groupCode: "MAYO", type: "hospital", label: "Flagship Medical Center" },
  { code: "US", city: "Dallas", groupCode: "MCKS", type: "wholesale_agency", label: "National Wholesale Distribution Hub" },
  { code: "GB", city: "London", groupCode: "BUPA", type: "clinic", label: "Harley Street Global Clinic" },
  { code: "DE", city: "Berlin", groupCode: "CHAR", type: "hospital", label: "University Medical Campus" },
  { code: "SG", city: "Singapore", groupCode: "ZUEL", type: "wholesale_agency", label: "Changi Cold-Chain Agency" },
  { code: "AE", city: "Dubai", groupCode: "MCLI", type: "hospital", label: "Dubai Healthcare City Hospital" },
  { code: "TH", city: "Bangkok", groupCode: "BUMR", type: "hospital", label: "Sukhumvit International Hospital" },
  { code: "CH", city: "Basel", groupCode: "ROCH", type: "wholesale_agency", label: "Global Diagnostics Supply Hub" },
  { code: "AU", city: "Sydney", groupCode: "RAMS", type: "hospital", label: "North Shore Acute Hospital" },
];

const GROUP_BY_CODE = Object.fromEntries(HEALTHCARE_GROUPS.map((g) => [g.code, g]));
const ITEM_BY_SKU = Object.fromEntries(HEALTHCARE_ITEMS.map((i) => [i.sku, i]));
const ADDON_BY_SKU = Object.fromEntries(HEALTHCARE_ADDONS.map((a) => [a.sku, a]));

const CYCLE_TYPES: HealthcareFacilityType[] = ["hospital", "clinic", "medical_store", "wholesale_agency"];

function buildAllFacilities(): HealthcareFacility[] {
  const out: HealthcareFacility[] = [];
  const usedIds = new Set<string>();

  for (const hub of FLAGSHIP_HUBS) {
    const country = COUNTRIES.find((c) => c.code === hub.code);
    if (!country) continue;
    const grp = GROUP_BY_CODE[hub.groupCode] ?? HEALTHCARE_GROUPS[0];
    const reg = REGULATOR_BY_COUNTRY[country.code] ?? regionalFallback(country.region);
    const id = `HLT-F-${hub.code}-${hub.groupCode}-${hub.type.slice(0, 3).toUpperCase()}`;
    if (usedIds.has(id)) continue;
    usedIds.add(id);
    out.push({
      facilityId: id,
      groupCode: grp.code,
      groupName: grp.name,
      facilityName: `${grp.name} — ${hub.label}`,
      facilityType: hub.type,
      city: hub.city,
      countryCode: country.code,
      countryName: country.name,
      region: country.region,
      currency: country.currency,
      regulatorStd: reg.std,
      taxPct: reg.taxPct,
      deliveryFeeUsd: reg.fee,
      priceMultiplier: reg.mult,
      openHours: hub.type === "hospital" || hub.type === "medical_store" ? "24/7 Open" : "08:00 – 20:00",
      emergency24x7: hub.type === "hospital",
      coldChainCertified: true,
      isFlagship: true,
    });
  }

  // Ensure every single one of the 195 countries has at least one accredited healthcare facility
  // rotating across Hospital, Clinic, Medical Store, and Wholesale Agency globally.
  COUNTRIES.forEach((country, idx) => {
    const existingForCountry = out.filter((f) => f.countryCode === country.code);
    if (existingForCountry.length > 0) return;
    const fType = CYCLE_TYPES[idx % CYCLE_TYPES.length];
    const matchingGroups = HEALTHCARE_GROUPS.filter((g) => g.facilityTypes.includes(fType));
    const grp = matchingGroups[idx % matchingGroups.length] ?? HEALTHCARE_GROUPS[0];
    const reg = REGULATOR_BY_COUNTRY[country.code] ?? regionalFallback(country.region);
    const typeLabel =
      fType === "hospital"
        ? "International Hospital"
        : fType === "clinic"
          ? "Polyclinic & Lab"
          : fType === "medical_store"
            ? "24×7 Medical Store"
            : "Wholesale Medical Agency";
    const id = `HLT-${country.code}-${fType.slice(0, 3).toUpperCase()}-01`;
    if (usedIds.has(id)) return;
    usedIds.add(id);
    out.push({
      facilityId: id,
      groupCode: grp.code,
      groupName: grp.name,
      facilityName: `${country.name} ${typeLabel}`,
      facilityType: fType,
      city: `${country.name} Capital Hub`,
      countryCode: country.code,
      countryName: country.name,
      region: country.region,
      currency: country.currency,
      regulatorStd: reg.std,
      taxPct: reg.taxPct,
      deliveryFeeUsd: reg.fee,
      priceMultiplier: reg.mult,
      openHours: fType === "hospital" || fType === "medical_store" ? "24/7 Open" : "08:00 – 19:00",
      emergency24x7: fType === "hospital",
      coldChainCertified: true,
      isFlagship: false,
    });
  });

  return out;
}

export const ALL_HEALTHCARE_FACILITIES: HealthcareFacility[] = buildAllFacilities();
const FACILITY_BY_ID = Object.fromEntries(ALL_HEALTHCARE_FACILITIES.map((f) => [f.facilityId, f]));

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteHealthcareOrder(input: {
  facilityId: string;
  fulfillmentMode: HealthcareFulfillmentMode;
  items: HealthcareLineInput[];
  addons?: HealthcareAddonLineInput[];
  coinUsd?: number;
}) {
  const facility = FACILITY_BY_ID[input.facilityId];
  if (!facility) return null;

  const lineItems: {
    sku: string;
    name: string;
    category: HealthcareCategoryId;
    groupName: string;
    packOrUnit: string;
    regulatoryCode: string;
    accreditationStd: string;
    prescriptionRequired: boolean;
    coldChain: boolean;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.items) {
    const item = ITEM_BY_SKU[line.sku];
    if (!item) continue;
    const maxQty = item.category === "wholesale_bulk" ? 100 : 25;
    const qty = Math.min(maxQty, Math.max(item.minQty, Math.floor(line.quantity || 1)));
    const unitPriceUsd = round2(item.basePriceUsd * facility.priceMultiplier);
    lineItems.push({
      sku: item.sku,
      name: item.name,
      category: item.category,
      groupName: item.groupName,
      packOrUnit: item.packOrUnit,
      regulatoryCode: item.regulatoryCode,
      accreditationStd: item.accreditationStd,
      prescriptionRequired: item.prescriptionRequired,
      coldChain: item.coldChain,
      quantity: qty,
      unitPriceUsd,
      lineTotalUsd: round2(unitPriceUsd * qty),
    });
  }

  if (lineItems.length === 0) return null;

  const subtotalUsd = round2(lineItems.reduce((sum, l) => sum + l.lineTotalUsd, 0));
  const itemCount = lineItems.reduce((sum, l) => sum + l.quantity, 0);
  const requiresPrescription = lineItems.some((l) => l.prescriptionRequired);
  const hasColdChain = lineItems.some((l) => l.coldChain);

  const addonLines: {
    sku: string;
    name: string;
    unitLabel: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.addons ?? []) {
    const addon = ADDON_BY_SKU[line.sku];
    if (!addon) continue;
    const qty = addon.perItem ? itemCount : Math.min(5, Math.max(1, Math.floor(line.quantity || 1)));
    const unitPriceUsd = round2(addon.basePriceUsd * facility.priceMultiplier);
    addonLines.push({
      sku: addon.sku,
      name: addon.name,
      unitLabel: addon.unitLabel,
      quantity: qty,
      unitPriceUsd,
      lineTotalUsd: round2(unitPriceUsd * qty),
    });
  }

  const addonsSubtotalUsd = round2(addonLines.reduce((sum, a) => sum + a.lineTotalUsd, 0));
  const shippingFeeUsd =
    input.fulfillmentMode === "home_delivery"
      ? round2(facility.deliveryFeeUsd + (hasColdChain ? 8 : 0))
      : input.fulfillmentMode === "wholesale_freight"
        ? round2(facility.deliveryFeeUsd * 3.5 + (hasColdChain ? 24 : 0))
        : 0;

  const taxableBase = subtotalUsd + addonsSubtotalUsd + shippingFeeUsd;
  const taxPct = facility.taxPct;
  const taxUsd = round2((taxableBase * taxPct) / 100);
  const totalUsd = round2(taxableBase + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    facility,
    fulfillmentMode: input.fulfillmentMode,
    items: lineItems,
    itemCount,
    requiresPrescription,
    hasColdChain,
    addons: addonLines,
    subtotalUsd,
    addonsSubtotalUsd,
    shippingFeeUsd,
    taxPct,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
