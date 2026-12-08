import { NextRequest, NextResponse } from "next/server";
import { fetchSupabaseRaw } from "@/lib/supabaseServer";

export type SeasonKey = "rabi" | "kharif" | "zaid";
export type CalendarStatus = "sow_now" | "growing_now" | "off_season";

interface CropSpec {
  id: string;
  commodityKey: string;
  nameEn: string;
  nameHi: string;
  categoryEn: string;
  categoryHi: string;
  optTemp: [number, number];
  optSoil: [number, number];
  optHumidity: [number, number];
  tonsPerHa: number;
  isMajorAreaCrop: boolean;
  sowingMonths: number[];
  activeMonths: number[];
  sowingWindowEn: string;
  sowingWindowHi: string;
}

interface DistrictProfile {
  id: string;
  nameEn: string;
  nameHi: string;
  stateEn: string;
  stateHi: string;
  lat: number;
  lng: number;
  soilTypeEn: string;
  soilTypeHi: string;
  avgFieldHa: number;
  majorBySeason: Record<SeasonKey, string[]>;
  cropsBySeason: Record<SeasonKey, CropSpec[]>;
}

interface MarketBenchmark {
  priceInrPerQ: number;
  demandLevelEn: string;
  demandLevelHi: string;
  priceBasisEn: string;
  priceBasisHi: string;
}

interface LiveMandiItem {
  name: string;
  grade?: string;
  usd_per_mt?: number;
  pct_change?: number;
  inr_per_quintal: number;
  markets?: number;
  as_of?: string;
}

interface LiveMandiFeed {
  lastReviewed: string;
  source: string;
  byKey: Record<string, LiveMandiItem>;
  pulseList: LiveMandiItem[];
}

const DEFAULT_MARKET_BENCHMARKS: Record<string, MarketBenchmark> = {
  wheat: {
    priceInrPerQ: 2425,
    demandLevelEn: "High Demand (MSP Assured)",
    demandLevelHi: "उच्च मांग (MSP सुनिश्चित)",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  mustard: {
    priceInrPerQ: 5950,
    demandLevelEn: "High Oilseed Demand",
    demandLevelHi: "तिलहन की उच्च मांग",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  sugarcane: {
    priceInrPerQ: 386,
    demandLevelEn: "Steady Sugar Mill Need",
    demandLevelHi: "चीनी मिल की स्थिर मांग",
    priceBasisEn: "Haryana SAP Reference",
    priceBasisHi: "हरियाणा राज्य मूल्य",
  },
  berseem: {
    priceInrPerQ: 320,
    demandLevelEn: "Local Dairy Fodder Need",
    demandLevelHi: "स्थानीय डेयरी चारा मांग",
    priceBasisEn: "Local Fodder Rate",
    priceBasisHi: "स्थानीय चारा दर",
  },
  gram: {
    priceInrPerQ: 7000,
    demandLevelEn: "Strong Mandi Demand",
    demandLevelHi: "मंडी में मजबूत मांग",
    priceBasisEn: "Agmarknet Mandi Rate",
    priceBasisHi: "मंडी थोक भाव",
  },
  barley: {
    priceInrPerQ: 1980,
    demandLevelEn: "Moderate Industrial Demand",
    demandLevelHi: "मध्यम मांग",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  potato: {
    priceInrPerQ: 1150,
    demandLevelEn: "High Daily Consumption",
    demandLevelHi: "दैनिक खपत मांग",
    priceBasisEn: "Regional Mandi Ref",
    priceBasisHi: "क्षेत्रीय मंडी संदर्भ",
  },
  rice: {
    priceInrPerQ: 3550,
    demandLevelEn: "Active Mandi Trade",
    demandLevelHi: "सक्रिय मंडी व्यापार",
    priceBasisEn: "Agmarknet Mandi Rate",
    priceBasisHi: "मंडी थोक भाव",
  },
  cotton: {
    priceInrPerQ: 9000,
    demandLevelEn: "High Textile Demand",
    demandLevelHi: "उच्च कपास मांग",
    priceBasisEn: "Agmarknet Mandi Rate",
    priceBasisHi: "मंडी थोक भाव",
  },
  jowar: {
    priceInrPerQ: 3371,
    demandLevelEn: "Dairy & Millet Demand",
    demandLevelHi: "चारा व मोटा अनाज मांग",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  bajra: {
    priceInrPerQ: 2625,
    demandLevelEn: "Steady Millet Demand",
    demandLevelHi: "बाजरा की स्थिर मांग",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  maize: {
    priceInrPerQ: 2225,
    demandLevelEn: "Feed & Ethanol Demand",
    demandLevelHi: "चारा व एथेनॉल मांग",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  guar: {
    priceInrPerQ: 5400,
    demandLevelEn: "Export & Gum Demand",
    demandLevelHi: "निर्यात व ग्वार गम मांग",
    priceBasisEn: "Regional Mandi Ref",
    priceBasisHi: "क्षेत्रीय मंडी संदर्भ",
  },
  moong: {
    priceInrPerQ: 7750,
    demandLevelEn: "High Pulse Demand",
    demandLevelHi: "दलहन की उच्च मांग",
    priceBasisEn: "Agmarknet Mandi Rate",
    priceBasisHi: "मंडी थोक भाव",
  },
  sunflower: {
    priceInrPerQ: 7280,
    demandLevelEn: "Edible Oil Demand",
    demandLevelHi: "खाद्य तेल मांग",
    priceBasisEn: "Govt MSP Reference",
    priceBasisHi: "सरकारी MSP दर",
  },
  fodder_maize: {
    priceInrPerQ: 310,
    demandLevelEn: "Summer Dairy Fodder",
    demandLevelHi: "गर्मी का हरा चारा मांग",
    priceBasisEn: "Local Fodder Rate",
    priceBasisHi: "स्थानीय चारा दर",
  },
};

const DISTRICTS: Record<string, DistrictProfile> = {
  panipat: {
    id: "panipat",
    nameEn: "Panipat",
    nameHi: "पानीपत",
    stateEn: "Haryana",
    stateHi: "हरियाणा",
    lat: 29.3909,
    lng: 76.9635,
    soilTypeEn: "Alluvial Loam (Yamuna Basin)",
    soilTypeHi: "जलोढ़ दोमट (यमुना बेसिन)",
    avgFieldHa: 0.48,
    majorBySeason: {
      rabi: ["Wheat (Gehu)", "Mustard (Sarson)", "Sugarcane"],
      kharif: ["Basmati Paddy", "Sugarcane", "Sorghum (Jowar)"],
      zaid: ["Green Gram (Moong)", "Fodder Maize"],
    },
    cropsBySeason: {
      rabi: [
        {
          id: "wheat",
          commodityKey: "wheat",
          nameEn: "Wheat (HD-2967 / DBW-187)",
          nameHi: "गेहूँ (HD-2967 / DBW-187)",
          categoryEn: "Primary Cereal",
          categoryHi: "प्रमुख अनाज",
          optTemp: [10, 25],
          optSoil: [0.2, 0.42],
          optHumidity: [40, 80],
          tonsPerHa: 4.9,
          isMajorAreaCrop: true,
          sowingMonths: [11, 12],
          activeMonths: [11, 12, 1, 2, 3, 4],
          sowingWindowEn: "Nov - Dec",
          sowingWindowHi: "नवंबर - दिसंबर",
        },
        {
          id: "mustard",
          commodityKey: "mustard",
          nameEn: "Mustard (RH-749 Sarson)",
          nameHi: "सरसों (RH-749)",
          categoryEn: "Oilseed",
          categoryHi: "तिलहन",
          optTemp: [12, 26],
          optSoil: [0.14, 0.35],
          optHumidity: [35, 72],
          tonsPerHa: 2.1,
          isMajorAreaCrop: true,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2, 3],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
        {
          id: "sugarcane",
          commodityKey: "sugarcane",
          nameEn: "Sugarcane (Co-0238)",
          nameHi: "गन्ना (Co-0238)",
          categoryEn: "Annual Cash Crop",
          categoryHi: "नकदी फसल",
          optTemp: [14, 34],
          optSoil: [0.24, 0.45],
          optHumidity: [45, 85],
          tonsPerHa: 78.0,
          isMajorAreaCrop: true,
          sowingMonths: [2, 3, 10],
          activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          sowingWindowEn: "Feb - Mar / Oct",
          sowingWindowHi: "फरवरी - मार्च / अक्तू",
        },
        {
          id: "berseem",
          commodityKey: "berseem",
          nameEn: "Berseem (Fodder Clover)",
          nameHi: "बरसीम (हरा चारा)",
          categoryEn: "Winter Fodder",
          categoryHi: "शीतकालीन चारा",
          optTemp: [10, 24],
          optSoil: [0.25, 0.45],
          optHumidity: [50, 85],
          tonsPerHa: 62.0,
          isMajorAreaCrop: false,
          sowingMonths: [10, 11, 12],
          activeMonths: [10, 11, 12, 1, 2, 3, 4],
          sowingWindowEn: "Oct - Dec",
          sowingWindowHi: "अक्टूबर - दिसंबर",
        },
      ],
      kharif: [
        {
          id: "basmati",
          commodityKey: "rice",
          nameEn: "Basmati Paddy (PB-1121 / 1509)",
          nameHi: "बासमती धान (PB-1121 / 1509)",
          categoryEn: "Export Cereal",
          categoryHi: "प्रमुख धान",
          optTemp: [24, 36],
          optSoil: [0.3, 0.55],
          optHumidity: [60, 92],
          tonsPerHa: 4.3,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
        {
          id: "sugarcane_k",
          commodityKey: "sugarcane",
          nameEn: "Sugarcane (Standing Kharif)",
          nameHi: "गन्ना (खरीफ वृद्धि)",
          categoryEn: "Cash Crop",
          categoryHi: "नकदी फसल",
          optTemp: [22, 38],
          optSoil: [0.25, 0.48],
          optHumidity: [50, 90],
          tonsPerHa: 78.0,
          isMajorAreaCrop: true,
          sowingMonths: [2, 3, 10],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Feb - Apr",
          sowingWindowHi: "फरवरी - अप्रैल",
        },
        {
          id: "jowar",
          commodityKey: "jowar",
          nameEn: "Sorghum (Jowar Fodder)",
          nameHi: "ज्वार (चारा व अनाज)",
          categoryEn: "Millet / Fodder",
          categoryHi: "मोटा अनाज / चारा",
          optTemp: [24, 38],
          optSoil: [0.16, 0.36],
          optHumidity: [40, 80],
          tonsPerHa: 28.0,
          isMajorAreaCrop: false,
          sowingMonths: [6, 7, 8],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Jun - Aug",
          sowingWindowHi: "जून - अगस्त",
        },
      ],
      zaid: [
        {
          id: "moong",
          commodityKey: "moong",
          nameEn: "Summer Moong (MH-421)",
          nameHi: "ग्रीष्म मूंग (MH-421)",
          categoryEn: "Short-Cycle Pulse",
          categoryHi: "दलहन (65 दिन)",
          optTemp: [25, 39],
          optSoil: [0.16, 0.32],
          optHumidity: [30, 65],
          tonsPerHa: 1.35,
          isMajorAreaCrop: true,
          sowingMonths: [3, 4],
          activeMonths: [3, 4, 5, 6],
          sowingWindowEn: "Mar - Apr",
          sowingWindowHi: "मार्च - अप्रैल",
        },
        {
          id: "fodder_maize",
          commodityKey: "fodder_maize",
          nameEn: "Fodder Maize",
          nameHi: "चारा मक्का",
          categoryEn: "Summer Fodder",
          categoryHi: "ग्रीष्म चारा",
          optTemp: [24, 38],
          optSoil: [0.2, 0.38],
          optHumidity: [35, 70],
          tonsPerHa: 34.0,
          isMajorAreaCrop: true,
          sowingMonths: [3, 4, 5],
          activeMonths: [3, 4, 5, 6],
          sowingWindowEn: "Mar - May",
          sowingWindowHi: "मार्च - मई",
        },
      ],
    },
  },
  jind: {
    id: "jind",
    nameEn: "Jind (Survey Belt)",
    nameHi: "जींद (सर्वेक्षण क्षेत्र)",
    stateEn: "Haryana",
    stateHi: "हरियाणा",
    lat: 29.4045,
    lng: 76.1883,
    soilTypeEn: "Sandy Loam to Clay Loam",
    soilTypeHi: "बलुई दोमट से चिकनी दोमट",
    avgFieldHa: 0.42,
    majorBySeason: {
      rabi: ["Wheat", "Mustard (Sarson)", "Desi Chana"],
      kharif: ["Cotton (Narma)", "Basmati Paddy", "Bajra"],
      zaid: ["Summer Moong", "Guar"],
    },
    cropsBySeason: {
      rabi: [
        {
          id: "wheat",
          commodityKey: "wheat",
          nameEn: "Wheat (WH-1105 / HD-3086)",
          nameHi: "गेहूँ (WH-1105 / HD-3086)",
          categoryEn: "Primary Cereal",
          categoryHi: "प्रमुख अनाज",
          optTemp: [10, 25],
          optSoil: [0.2, 0.42],
          optHumidity: [40, 80],
          tonsPerHa: 4.7,
          isMajorAreaCrop: true,
          sowingMonths: [11, 12],
          activeMonths: [11, 12, 1, 2, 3, 4],
          sowingWindowEn: "Nov - Dec",
          sowingWindowHi: "नवंबर - दिसंबर",
        },
        {
          id: "mustard",
          commodityKey: "mustard",
          nameEn: "Mustard (RH-0749)",
          nameHi: "सरसों (RH-0749)",
          categoryEn: "Major Oilseed",
          categoryHi: "प्रमुख तिलहन",
          optTemp: [11, 26],
          optSoil: [0.14, 0.34],
          optHumidity: [35, 70],
          tonsPerHa: 2.2,
          isMajorAreaCrop: true,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2, 3],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
        {
          id: "gram",
          commodityKey: "gram",
          nameEn: "Chickpea / Desi Chana",
          nameHi: "देसी चना",
          categoryEn: "High-Price Pulse",
          categoryHi: "रबी दलहन",
          optTemp: [12, 27],
          optSoil: [0.12, 0.28],
          optHumidity: [30, 65],
          tonsPerHa: 1.65,
          isMajorAreaCrop: false,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2, 3],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
      ],
      kharif: [
        {
          id: "cotton",
          commodityKey: "cotton",
          nameEn: "Cotton (Bt Narma / Desi)",
          nameHi: "कपास (नरमा / देसी)",
          categoryEn: "Fiber Crop",
          categoryHi: "नकदी फसल",
          optTemp: [24, 39],
          optSoil: [0.18, 0.36],
          optHumidity: [40, 78],
          tonsPerHa: 2.4,
          isMajorAreaCrop: true,
          sowingMonths: [4, 5, 6],
          activeMonths: [5, 6, 7, 8, 9, 10, 11],
          sowingWindowEn: "Apr - Jun",
          sowingWindowHi: "अप्रैल - जून",
        },
        {
          id: "paddy",
          commodityKey: "rice",
          nameEn: "Basmati Paddy",
          nameHi: "बासमती धान",
          categoryEn: "Cereal",
          categoryHi: "अनाज",
          optTemp: [24, 36],
          optSoil: [0.28, 0.52],
          optHumidity: [58, 90],
          tonsPerHa: 4.1,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
        {
          id: "bajra",
          commodityKey: "bajra",
          nameEn: "Pearl Millet (Bajra)",
          nameHi: "बाजरा",
          categoryEn: "Millet",
          categoryHi: "बाजरा",
          optTemp: [25, 40],
          optSoil: [0.12, 0.28],
          optHumidity: [30, 72],
          tonsPerHa: 2.3,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
      ],
      zaid: [
        {
          id: "moong",
          commodityKey: "moong",
          nameEn: "Summer Moong",
          nameHi: "ग्रीष्म मूंग",
          categoryEn: "Pulse",
          categoryHi: "दलहन",
          optTemp: [25, 39],
          optSoil: [0.15, 0.32],
          optHumidity: [30, 65],
          tonsPerHa: 1.3,
          isMajorAreaCrop: true,
          sowingMonths: [3, 4],
          activeMonths: [3, 4, 5, 6],
          sowingWindowEn: "Mar - Apr",
          sowingWindowHi: "मार्च - अप्रैल",
        },
        {
          id: "guar",
          commodityKey: "guar",
          nameEn: "Cluster Bean (Guar)",
          nameHi: "ग्वार",
          categoryEn: "Legume",
          categoryHi: "फलीदार फसल",
          optTemp: [26, 42],
          optSoil: [0.1, 0.25],
          optHumidity: [25, 60],
          tonsPerHa: 1.45,
          isMajorAreaCrop: false,
          sowingMonths: [4, 5, 6],
          activeMonths: [4, 5, 6, 7, 8, 9],
          sowingWindowEn: "Apr - Jun",
          sowingWindowHi: "अप्रैल - जून",
        },
      ],
    },
  },
  karnal: {
    id: "karnal",
    nameEn: "Karnal",
    nameHi: "करनाल",
    stateEn: "Haryana",
    stateHi: "हरियाणा",
    lat: 29.6857,
    lng: 76.9905,
    soilTypeEn: "Fertile Indo-Gangetic Alluvial",
    soilTypeHi: "उपजाऊ जलोढ़ मिट्टी",
    avgFieldHa: 0.52,
    majorBySeason: {
      rabi: ["Wheat", "Mustard", "Potato"],
      kharif: ["Basmati Rice", "Maize"],
      zaid: ["Summer Moong", "Sunflower"],
    },
    cropsBySeason: {
      rabi: [
        {
          id: "wheat",
          commodityKey: "wheat",
          nameEn: "Wheat (DBW-303 / HD-3226)",
          nameHi: "गेहूँ (DBW-303 / HD-3226)",
          categoryEn: "High-Yield Cereal",
          categoryHi: "प्रमुख अनाज",
          optTemp: [10, 24],
          optSoil: [0.22, 0.44],
          optHumidity: [45, 82],
          tonsPerHa: 5.3,
          isMajorAreaCrop: true,
          sowingMonths: [11, 12],
          activeMonths: [11, 12, 1, 2, 3, 4],
          sowingWindowEn: "Nov - Dec",
          sowingWindowHi: "नवंबर - दिसंबर",
        },
        {
          id: "potato",
          commodityKey: "potato",
          nameEn: "Potato (Kufri Pukhraj)",
          nameHi: "आलू (कुफरी पुखराज)",
          categoryEn: "Vegetable Crop",
          categoryHi: "सब्जी फसल",
          optTemp: [12, 24],
          optSoil: [0.24, 0.42],
          optHumidity: [50, 80],
          tonsPerHa: 26.0,
          isMajorAreaCrop: true,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
        {
          id: "mustard",
          commodityKey: "mustard",
          nameEn: "Mustard",
          nameHi: "सरसों",
          categoryEn: "Oilseed",
          categoryHi: "तिलहन",
          optTemp: [12, 26],
          optSoil: [0.15, 0.34],
          optHumidity: [35, 72],
          tonsPerHa: 2.15,
          isMajorAreaCrop: true,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2, 3],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
      ],
      kharif: [
        {
          id: "rice",
          commodityKey: "rice",
          nameEn: "Basmati Rice (CSR-30 / PB-1509)",
          nameHi: "बासमती धान (CSR-30 / PB-1509)",
          categoryEn: "Major Cereal",
          categoryHi: "प्रमुख धान",
          optTemp: [24, 36],
          optSoil: [0.3, 0.56],
          optHumidity: [60, 92],
          tonsPerHa: 4.5,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
        {
          id: "maize",
          commodityKey: "maize",
          nameEn: "Kharif Maize (Diversification)",
          nameHi: "खरीफ मक्का",
          categoryEn: "Coarse Cereal",
          categoryHi: "मक्का फसल",
          optTemp: [22, 35],
          optSoil: [0.2, 0.38],
          optHumidity: [50, 82],
          tonsPerHa: 4.2,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
      ],
      zaid: [
        {
          id: "sunflower",
          commodityKey: "sunflower",
          nameEn: "Spring Sunflower",
          nameHi: "सूरजमुखी",
          categoryEn: "Oilseed",
          categoryHi: "तिलहन",
          optTemp: [20, 34],
          optSoil: [0.18, 0.35],
          optHumidity: [35, 70],
          tonsPerHa: 1.9,
          isMajorAreaCrop: true,
          sowingMonths: [2, 3],
          activeMonths: [2, 3, 4, 5, 6],
          sowingWindowEn: "Feb - Mar",
          sowingWindowHi: "फरवरी - मार्च",
        },
        {
          id: "moong",
          commodityKey: "moong",
          nameEn: "Summer Moong",
          nameHi: "ग्रीष्म मूंग",
          categoryEn: "Pulse",
          categoryHi: "दलहन",
          optTemp: [25, 38],
          optSoil: [0.16, 0.32],
          optHumidity: [30, 65],
          tonsPerHa: 1.4,
          isMajorAreaCrop: true,
          sowingMonths: [3, 4],
          activeMonths: [3, 4, 5, 6],
          sowingWindowEn: "Mar - Apr",
          sowingWindowHi: "मार्च - अप्रैल",
        },
      ],
    },
  },
  hisar: {
    id: "hisar",
    nameEn: "Hisar",
    nameHi: "हिसार",
    stateEn: "Haryana",
    stateHi: "हरियाणा",
    lat: 29.1492,
    lng: 75.7217,
    soilTypeEn: "Arid Sandy Loam (Western Zone)",
    soilTypeHi: "शुष्क बलुई दोमट (पश्चिमी क्षेत्र)",
    avgFieldHa: 0.56,
    majorBySeason: {
      rabi: ["Mustard (Sarson)", "Wheat", "Barley"],
      kharif: ["Cotton", "Bajra", "Guar"],
      zaid: ["Summer Moong"],
    },
    cropsBySeason: {
      rabi: [
        {
          id: "mustard",
          commodityKey: "mustard",
          nameEn: "Mustard (RH-30 / RH-725)",
          nameHi: "सरसों (RH-30 / RH-725)",
          categoryEn: "Primary Oilseed",
          categoryHi: "प्रमुख तिलहन",
          optTemp: [10, 26],
          optSoil: [0.12, 0.32],
          optHumidity: [30, 68],
          tonsPerHa: 2.3,
          isMajorAreaCrop: true,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2, 3],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
        {
          id: "wheat",
          commodityKey: "wheat",
          nameEn: "Wheat (WH-1142 Semi-Arid)",
          nameHi: "गेहूँ (WH-1142)",
          categoryEn: "Cereal",
          categoryHi: "अनाज",
          optTemp: [10, 25],
          optSoil: [0.18, 0.38],
          optHumidity: [38, 76],
          tonsPerHa: 4.5,
          isMajorAreaCrop: true,
          sowingMonths: [11, 12],
          activeMonths: [11, 12, 1, 2, 3, 4],
          sowingWindowEn: "Nov - Dec",
          sowingWindowHi: "नवंबर - दिसंबर",
        },
        {
          id: "barley",
          commodityKey: "barley",
          nameEn: "Barley (BH-946)",
          nameHi: "जौ (BH-946)",
          categoryEn: "Low-Water Cereal",
          categoryHi: "कम पानी वाला अनाज",
          optTemp: [10, 25],
          optSoil: [0.12, 0.3],
          optHumidity: [30, 68],
          tonsPerHa: 3.8,
          isMajorAreaCrop: true,
          sowingMonths: [10, 11],
          activeMonths: [10, 11, 12, 1, 2, 3],
          sowingWindowEn: "Oct - Nov",
          sowingWindowHi: "अक्टूबर - नवंबर",
        },
      ],
      kharif: [
        {
          id: "cotton",
          commodityKey: "cotton",
          nameEn: "Cotton (H-1098 / Bt Hybrid)",
          nameHi: "कपास (H-1098 / नरमा)",
          categoryEn: "Cash Crop",
          categoryHi: "प्रमुख नकदी फसल",
          optTemp: [25, 40],
          optSoil: [0.15, 0.34],
          optHumidity: [35, 72],
          tonsPerHa: 2.5,
          isMajorAreaCrop: true,
          sowingMonths: [4, 5],
          activeMonths: [5, 6, 7, 8, 9, 10, 11],
          sowingWindowEn: "Apr - May",
          sowingWindowHi: "अप्रैल - मई",
        },
        {
          id: "bajra",
          commodityKey: "bajra",
          nameEn: "Pearl Millet (HHB-299 Bajra)",
          nameHi: "बाजरा (HHB-299)",
          categoryEn: "Millet",
          categoryHi: "बाजरा",
          optTemp: [26, 42],
          optSoil: [0.1, 0.28],
          optHumidity: [25, 65],
          tonsPerHa: 2.4,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
        {
          id: "guar",
          commodityKey: "guar",
          nameEn: "Cluster Bean (HG-2-20 Guar)",
          nameHi: "ग्वार (HG-2-20)",
          categoryEn: "Industrial Legume",
          categoryHi: "ग्वार फली",
          optTemp: [26, 42],
          optSoil: [0.09, 0.25],
          optHumidity: [25, 60],
          tonsPerHa: 1.6,
          isMajorAreaCrop: true,
          sowingMonths: [6, 7],
          activeMonths: [6, 7, 8, 9, 10],
          sowingWindowEn: "Jun - Jul",
          sowingWindowHi: "जून - जुलाई",
        },
      ],
      zaid: [
        {
          id: "moong",
          commodityKey: "moong",
          nameEn: "Summer Moong",
          nameHi: "ग्रीष्म मूंग",
          categoryEn: "Pulse",
          categoryHi: "दलहन",
          optTemp: [25, 40],
          optSoil: [0.14, 0.3],
          optHumidity: [28, 60],
          tonsPerHa: 1.25,
          isMajorAreaCrop: true,
          sowingMonths: [3, 4],
          activeMonths: [3, 4, 5, 6],
          sowingWindowEn: "Mar - Apr",
          sowingWindowHi: "मार्च - अप्रैल",
        },
      ],
    },
  },
};

function detectCurrentSeason(date = new Date()): SeasonKey {
  const month = date.getMonth() + 1;
  if (month >= 6 && month <= 10) return "kharif";
  if (month >= 4 && month <= 5) return "zaid";
  return "rabi";
}

function getMonthName(monthNum: number): { en: string; hi: string } {
  const namesEn = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const namesHi = [
    "जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून",
    "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर",
  ];
  const idx = Math.max(0, Math.min(11, monthNum - 1));
  return { en: namesEn[idx], hi: namesHi[idx] };
}

function evaluateCropCalendar(
  crop: CropSpec,
  currentMonth: number,
  selectedSeason: SeasonKey,
  detectedSeason: SeasonKey
): {
  status: CalendarStatus;
  badgeEn: string;
  badgeHi: string;
  scoreDelta: number;
} {
  if (crop.sowingMonths.includes(currentMonth) && selectedSeason === detectedSeason) {
    return {
      status: "sow_now",
      badgeEn: `Ideal Sowing Window (${crop.sowingWindowEn})`,
      badgeHi: `बुवाई का सही समय (${crop.sowingWindowHi})`,
      scoreDelta: 0.08,
    };
  }
  if (crop.activeMonths.includes(currentMonth) && selectedSeason === detectedSeason) {
    return {
      status: "growing_now",
      badgeEn: `In Season Now (Sown ${crop.sowingWindowEn})`,
      badgeHi: `वर्तमान मौसम अनुकूल (${crop.sowingWindowHi})`,
      scoreDelta: 0.02,
    };
  }
  return {
    status: "off_season",
    badgeEn: `Off-Season Today (Sow ${crop.sowingWindowEn})`,
    badgeHi: `अभी ऑफ-सीज़न (बुवाई ${crop.sowingWindowHi})`,
    scoreDelta: -0.22,
  };
}

function rangeFitScore(val: number, [min, max]: [number, number]): number {
  if (val >= min && val <= max) return 1.0;
  const dist = val < min ? min - val : val - max;
  const span = Math.max(1, max - min);
  return Math.max(0.25, 1 - dist / (span * 1.4));
}

function nearestDistrict(lat: number, lng: number): DistrictProfile {
  let best = DISTRICTS.panipat;
  let bestDist = Infinity;
  for (const d of Object.values(DISTRICTS)) {
    const d2 = (d.lat - lat) ** 2 + (d.lng - lng) ** 2;
    if (d2 < bestDist) {
      bestDist = d2;
      best = d;
    }
  }
  return best;
}

let marketFeedCache: { data: LiveMandiFeed; ts: number } | null = null;
const MARKET_TTL_MS = 600_000;

async function fetchLiveMarketDemand(): Promise<LiveMandiFeed | null> {
  if (marketFeedCache && Date.now() - marketFeedCache.ts < MARKET_TTL_MS) {
    return marketFeedCache.data;
  }

  try {
    const res = await fetch("https://tgkagro.com/prices/live_prices.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      last_reviewed?: string;
      source?: string;
      items?: LiveMandiItem[];
    };

    const items = Array.isArray(json.items) ? json.items : [];
    const byKey: Record<string, LiveMandiItem> = {};

    for (const item of items) {
      const n = (item.name || "").toLowerCase();
      if (n === "desi chana") byKey.gram = item;
      else if (n === "moong") byKey.moong = item;
      else if (n.includes("cotton")) byKey.cotton = item;
      else if (n === "rice") byKey.rice = item;
    }

    const pulseOrder = ["Desi Chana", "Raw Cotton (Kapas)", "Moong", "Rice"];
    const pulseList = pulseOrder
      .map((name) => items.find((i) => i.name === name))
      .filter((i): i is LiveMandiItem => Boolean(i));

    const feed: LiveMandiFeed = {
      lastReviewed: json.last_reviewed || "",
      source: json.source || "Agmarknet mandi modal prices",
      byKey,
      pulseList: pulseList.length > 0 ? pulseList : items.slice(0, 4),
    };

    marketFeedCache = { data: feed, ts: Date.now() };
    return feed;
  } catch {
    return null;
  }
}

const advisoryCache = new Map<string, { payload: unknown; ts: number }>();
const ADVISORY_TTL_MS = 300_000;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const districtParam = (sp.get("district") || "panipat").toLowerCase();
  const seasonParam = (sp.get("season") || "").toLowerCase();
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const detectedSeason = detectCurrentSeason(now);
  const season: SeasonKey =
    seasonParam === "kharif" || seasonParam === "zaid" || seasonParam === "rabi"
      ? seasonParam
      : detectedSeason;

  const rawLat = Number(sp.get("lat"));
  const rawLng = Number(sp.get("lng"));
  const hasCustomCoords =
    Number.isFinite(rawLat) &&
    Number.isFinite(rawLng) &&
    sp.has("lat") &&
    sp.has("lng");

  const profile = hasCustomCoords
    ? nearestDistrict(rawLat, rawLng)
    : DISTRICTS[districtParam] || DISTRICTS.panipat;

  const targetLat = hasCustomCoords ? rawLat : profile.lat;
  const targetLng = hasCustomCoords ? rawLng : profile.lng;
  const fieldAreaParam = Number(sp.get("fieldAreaHa"));

  const cacheKey = `${profile.id}:${season}:${currentMonth}:${targetLat.toFixed(2)},${targetLng.toFixed(2)}:${
    Number.isFinite(fieldAreaParam) ? fieldAreaParam.toFixed(2) : "avg"
  }`;

  const cached = advisoryCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < ADVISORY_TTL_MS) {
    return NextResponse.json(cached.payload, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
        "X-Cache": "HIT",
      },
    });
  }

  // Run weather + live market fetches in parallel
  const [meteoOutcome, marketFeed] = await Promise.all([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${targetLat.toFixed(
        4
      )}&longitude=${targetLng.toFixed(
        4
      )}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&hourly=soil_moisture_3_to_9cm,soil_temperature_6cm&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration&forecast_days=7&timezone=auto`,
      { cache: "no-store", signal: AbortSignal.timeout(5000) }
    )
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null),
    fetchLiveMarketDemand(),
  ]);

  const weather = {
    tempC: 18.5,
    humidityPct: 58,
    precipitationMm: 0,
    windKmh: 7.4,
    soilMoisture: 0.28,
    soilTempC: 17.2,
    rain7dMm: 0,
    et0MmDay: 2.5,
    source: "fallback-baseline",
  };

  if (meteoOutcome) {
    const m = meteoOutcome as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        wind_speed_10m?: number;
      };
      hourly?: {
        soil_moisture_3_to_9cm?: number[];
        soil_temperature_6cm?: number[];
      };
      daily?: {
        precipitation_sum?: number[];
        et0_fao_evapotranspiration?: number[];
      };
    };

    const rainSum = Array.isArray(m.daily?.precipitation_sum)
      ? m.daily!.precipitation_sum.reduce((s, x) => s + (Number(x) || 0), 0)
      : 0;

    weather.tempC = m.current?.temperature_2m ?? weather.tempC;
    weather.humidityPct = m.current?.relative_humidity_2m ?? weather.humidityPct;
    weather.precipitationMm = m.current?.precipitation ?? 0;
    weather.windKmh = m.current?.wind_speed_10m ?? weather.windKmh;
    weather.soilMoisture = m.hourly?.soil_moisture_3_to_9cm?.[0] ?? weather.soilMoisture;
    weather.soilTempC = m.hourly?.soil_temperature_6cm?.[0] ?? weather.soilTempC;
    weather.rain7dMm = Number(rainSum.toFixed(1));
    weather.et0MmDay = Number(
      (m.daily?.et0_fao_evapotranspiration?.[0] ?? 2.5).toFixed(2)
    );
    weather.source = "open-meteo-live";
  }

  let resolvedPlaceEn = `${profile.nameEn}, ${profile.stateEn}`;
  let resolvedPlaceHi = `${profile.nameHi}, ${profile.stateHi}`;
  if (hasCustomCoords) {
    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${targetLat}&lon=${targetLng}`,
        {
          headers: { "User-Agent": "LRVS-LandPortal/1.0" },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        }
      );
      if (nomRes.ok) {
        const nom = (await nomRes.json()) as {
          address?: {
            state_district?: string;
            county?: string;
            city?: string;
            town?: string;
            village?: string;
            state?: string;
          };
        };
        const addr = nom.address;
        const locality =
          addr?.city ||
          addr?.town ||
          addr?.village ||
          addr?.state_district ||
          addr?.county;
        if (locality) {
          resolvedPlaceEn = addr?.state ? `${locality}, ${addr.state}` : locality;
          resolvedPlaceHi = resolvedPlaceEn;
        }
      }
    } catch {
      // Keep district label
    }
  }

  let avgFieldHa =
    Number.isFinite(fieldAreaParam) && fieldAreaParam > 0
      ? fieldAreaParam
      : profile.avgFieldHa;

  if (!Number.isFinite(fieldAreaParam) || fieldAreaParam <= 0) {
    try {
      const boxDelta = 0.25;
      const sampleRes = await fetchSupabaseRaw(
        `/Polygons?select=area_hectares&centroid_x=gte.${(
          targetLng - boxDelta
        ).toFixed(2)}&centroid_x=lte.${(targetLng + boxDelta).toFixed(
          2
        )}&centroid_y=gte.${(targetLat - boxDelta).toFixed(
          2
        )}&centroid_y=lte.${(targetLat + boxDelta).toFixed(2)}&limit=50`
      );
      const areas = sampleRes.data
        .map((r) => r.area_hectares)
        .filter((a): a is number => typeof a === "number" && a > 0.01);
      if (areas.length > 0) {
        avgFieldHa = areas.reduce((s, a) => s + a, 0) / areas.length;
      }
    } catch {
      // Keep default district average
    }
  }

  const specs = profile.cropsBySeason[season];
  const recommendations = specs
    .map((crop) => {
      const tempFit = rangeFitScore(weather.tempC, crop.optTemp);
      const soilFit = rangeFitScore(weather.soilMoisture, crop.optSoil);
      const humFit = rangeFitScore(weather.humidityPct, crop.optHumidity);
      const regionalBonus = crop.isMajorAreaCrop ? 0.06 : 0.0;

      const calendar = evaluateCropCalendar(
        crop,
        currentMonth,
        season,
        detectedSeason
      );

      const liveItem = marketFeed?.byKey[crop.commodityKey];
      const fallbackBench =
        DEFAULT_MARKET_BENCHMARKS[crop.commodityKey] ||
        DEFAULT_MARKET_BENCHMARKS.wheat;

      const mandiPriceInrPerQ = liveItem?.inr_per_quintal ?? fallbackBench.priceInrPerQ;
      const isLiveMandi = Boolean(liveItem);
      const mandiCount = liveItem?.markets ?? null;
      const priceTrendPct = liveItem?.pct_change ?? null;

      // Small boost when live mandi demand spread is high (>100 active markets)
      const marketBonus =
        mandiCount && mandiCount >= 150 ? 0.04 : crop.isMajorAreaCrop ? 0.02 : 0;

      const rawScore =
        0.38 * tempFit +
        0.3 * soilFit +
        0.16 * humFit +
        regionalBonus +
        marketBonus +
        calendar.scoreDelta;

      const confidencePct = Math.min(98, Math.max(42, Math.round(rawScore * 100)));
      const estimatedFieldTons = Number((crop.tonsPerHa * avgFieldHa).toFixed(2));
      const estimatedFieldQuintals = Number((estimatedFieldTons * 10).toFixed(1));
      const estimatedValueInr = Math.round(estimatedFieldQuintals * mandiPriceInrPerQ);

      const reasonEn =
        calendar.status === "off_season"
          ? `Good yield potential (${crop.tonsPerHa} t/ha), but outside today's calendar window (wait until ${crop.sowingWindowEn}).`
          : `Fits today's ${weather.tempC}°C weather, matches active crop calendar, and carries ${
              isLiveMandi && mandiCount
                ? `active trade across ${mandiCount} mandis`
                : fallbackBench.demandLevelEn.toLowerCase()
            }.`;

      const reasonHi =
        calendar.status === "off_season"
          ? `अच्छी उपज क्षमता (${crop.tonsPerHa} t/ha), पर वर्तमान माह में बुवाई का समय नहीं (${crop.sowingWindowHi} में बोएं)।`
          : `आज के ${weather.tempC}°C तापमान व फसल कैलेंडर के अनुकूल और ${
              isLiveMandi && mandiCount
                ? `${mandiCount} मंडियों में सक्रिय व्यापार`
                : fallbackBench.demandLevelHi
            } के कारण उपयुक्त।`;

      return {
        id: crop.id,
        nameEn: crop.nameEn,
        nameHi: crop.nameHi,
        categoryEn: crop.categoryEn,
        categoryHi: crop.categoryHi,
        confidencePct,
        isMajorAreaCrop: crop.isMajorAreaCrop,
        yieldTonsPerHa: crop.tonsPerHa,
        estimatedFieldTons,
        estimatedFieldQuintals,
        sowingWindowEn: crop.sowingWindowEn,
        sowingWindowHi: crop.sowingWindowHi,
        calendarStatus: calendar.status,
        calendarBadgeEn: calendar.badgeEn,
        calendarBadgeHi: calendar.badgeHi,
        mandiPriceInrPerQ,
        isLiveMandi,
        mandiCount,
        priceTrendPct,
        priceBasisEn: isLiveMandi
          ? "Agmarknet Live Feed"
          : fallbackBench.priceBasisEn,
        priceBasisHi: isLiveMandi ? "लाइव मंडी भाव" : fallbackBench.priceBasisHi,
        demandLevelEn:
          mandiCount && mandiCount >= 150
            ? `High (${mandiCount} Mandis)`
            : fallbackBench.demandLevelEn,
        demandLevelHi:
          mandiCount && mandiCount >= 150
            ? `उच्च मांग (${mandiCount} मंडियां)`
            : fallbackBench.demandLevelHi,
        estimatedValueInr,
        reasonEn,
        reasonHi,
      };
    })
    .sort((a, b) => b.confidencePct - a.confidencePct);

  const monthObj = getMonthName(currentMonth);

  const payload = {
    location: {
      districtId: profile.id,
      labelEn: resolvedPlaceEn,
      labelHi: resolvedPlaceHi,
      lat: Number(targetLat.toFixed(4)),
      lng: Number(targetLng.toFixed(4)),
      soilTypeEn: profile.soilTypeEn,
      soilTypeHi: profile.soilTypeHi,
      avgFieldHa: Number(avgFieldHa.toFixed(2)),
    },
    season,
    detectedSeason,
    currentMonth: {
      number: currentMonth,
      nameEn: monthObj.en,
      nameHi: monthObj.hi,
    },
    majorCurrentCrops: profile.majorBySeason[season],
    weather,
    liveMarketPulse: (marketFeed?.pulseList || []).map((item) => ({
      name: item.name,
      inrPerQuintal: item.inr_per_quintal,
      pctChange: item.pct_change ?? 0,
      markets: item.markets ?? 0,
      asOf: item.as_of || marketFeed?.lastReviewed || "",
    })),
    recommendations,
    availableDistricts: Object.values(DISTRICTS).map((d) => ({
      id: d.id,
      nameEn: `${d.nameEn}, ${d.stateEn}`,
      nameHi: `${d.nameHi}, ${d.stateHi}`,
    })),
    openSourceApis: [
      "Open-Meteo 7-Day Weather, Rain & Soil Moisture API (Free / Keyless)",
      "TGK Agro Live Agmarknet Mandi Feed (Free / Keyless)",
      "OpenStreetMap Nominatim Geocoder",
    ],
  };

  advisoryCache.set(cacheKey, { payload, ts: Date.now() });

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
      "X-Cache": "MISS",
    },
  });
}
