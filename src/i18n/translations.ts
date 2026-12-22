import type {
  DataSourceType,
  DeliveryMode,
  DispatchStatus,
  IndustrialZone,
  MatchDetail,
  NodeType,
  PartCategory,
  SparePartListing,
} from '../types/spare';

export type Language = 'en' | 'mr';

export const TRANSLATIONS = {
  en: {
    appName: 'SparePulse',
    appTagline: 'Find nearby factory spare parts in minutes · MIDC & MIHAN',
    downtimeSaved: 'Downtime saved:',
    reset: 'Reset',
    signOut: 'Sign Out',
    theme: {
      light: 'Light',
      dark: 'Dark',
      toDark: 'Switch to dark theme',
      toLight: 'Switch to light theme',
    },
    sync: {
      live: 'Live Sync',
      syncing: 'Syncing...',
      offline: 'Reconnecting',
      errorTitle: 'Sync issue',
    },
    auth: {
      title: 'Sign in to SparePulse Network',
      subtitle:
        'Machine down? Find the exact spare part next door in minutes—live stock from nearby factories, dealers, and repair shops.',
      tabSignIn: 'Sign In',
      tabRegister: 'Register Factory / Shop',
      emailLabel: 'Work Email',
      passwordLabel: 'Password',
      nameLabel: 'Your Full Name',
      storeNameLabel: 'Factory / Shop Name',
      storeTypeLabel: 'Type',
      storeAreaLabel: 'Industrial Area',
      storePlotLabel: 'Plot / Shop Address',
      storePhoneLabel: 'Phone / WhatsApp',
      submitSignIn: 'Sign In',
      submitRegister: 'Create Account & Join Network',
      submitting: 'Please wait...',
      demoTitle: 'Quick Demo Accounts (click to fill & sign in)',
      networkStats: (nodes: number, listings: number, orders: number) =>
        `${nodes} active nodes · ${listings} parts synced · ${orders} orders`,
      roleAdmin: 'Cluster Admin',
      roleMember: 'Tenant Store',
    },
    nav: {
      finder: 'Find a Part',
      ingest: 'Share Idle Stock',
      dispatch: 'Orders & Replies',
      growth: 'Area Map & Plan',
      analytics: 'Cluster Analytics',
    },
    analyticsPage: {
      heading: 'Cluster-Wide Analytics & Capacity',
      subtitle:
        'Live SQL-aggregated inventory value, zone throughput, data reliability, and branch identities across MIDC & MIHAN.',
      kpiBranches: 'Active Branches',
      kpiSkus: 'In-Stock SKUs',
      kpiUnits: 'total units',
      kpiValue: 'Inventory Value',
      kpiCapacity: 'Daily Capacity',
      kpiOrdersPerDay: 'orders / day',
      kpiSaved: 'Downtime Saved',
      kpiActiveOrders: 'active orders',
      zoneTitle: 'Zone Distribution & Avg ETA',
      categoryTitle: 'Inventory by Category',
      sourceTitle: 'Data Reliability Mix',
      branchesTitle: 'Factory & Dealer Branch Directory',
      branchesSub: 'Per-branch codes, shifts, response rate & indexed stock value',
      cols: {
        branch: 'Branch / Code',
        zone: 'Zone',
        shift: 'Shift Hours',
        skus: 'SKUs / Units',
        value: 'Value (₹)',
        response: 'Reply Rate',
      },
      originLabel: 'Origin:',
      useMyLocation: 'Use GPS',
      gpsActive: 'GPS Origin',
      gpsUnavailable: 'GPS unavailable — using selected hub.',
    },
    toasts: {
      pingSentTitle: (nodeName: string) => `Message sent to ${nodeName}`,
      pingSentSub: (contact: string, mins: number) =>
        `${contact} usually replies in ~${mins} mins.`,
      dispatchTitle: (otp: string, deliveryOtp?: string) =>
        deliveryOtp
          ? `Pickup ${otp} · Delivery ${deliveryOtp}`
          : `Pickup confirmed · Code ${otp}`,
      dispatchSub: (mins: number, nodeName: string) =>
        `Ready in ~${mins} mins from ${nodeName}. Both 4-digit codes are required to close.`,
      codeVerifiedTitle: (type: 'pickup' | 'delivery') =>
        type === 'pickup' ? 'Pickup code verified' : 'Delivery code verified',
      codeVerifiedSub: (id: string, bothDone: boolean) =>
        bothDone
          ? `Order ${id}: both ends verified — ready to mark delivered.`
          : `Order ${id}: waiting for the other party's 4-digit code.`,
      publishedTitle: (count: number, nodeName?: string) =>
        nodeName
          ? `Added ${nodeName} + ${count} parts`
          : `Added ${count} parts to directory`,
      publishedSub: 'Visible on Area Map & searchable under Find a Part.',
      resetTitle: 'Demo reset',
      resetSub: 'Restored sample Hingna MIDC, MIHAN & Butibori parts.',
    },
    finder: {
      heading: 'What spare part do you need?',
      subtitle:
        'Type a part name, number, or size — spelling mistakes or rough notes are okay.',
      urgentOn: 'Machine Stopped: Urgent Mode ON',
      urgentOff: 'Normal Search',
      placeholder: 'Example: 6205 bearing, 2 inch valve, omron sensor...',
      clear: 'Clear',
      trySearching: 'Try searching:',
      examples: [
        { query: '6205 bearing', label: '6205 bearing', note: 'Common bearing' },
        { query: '62O5 2rs', label: '62O5 2rs', note: 'Even with typos' },
        { query: '2 inch ball valve', label: '2 inch ball valve', note: 'Matches 50mm too' },
        { query: 'omron sensor', label: 'omron sensor', note: 'Short name' },
        { query: 'B52 belt', label: 'B52 belt', note: 'V-belt' },
      ],
      areaLabel: 'Area:',
      allAreas: 'All Nearby Areas',
      fromLabel: 'From:',
      fromAll: 'Anywhere (Factories & Shops)',
      fromFactory: 'Nearby Factories',
      fromDealer: 'Local Dealers',
      fromRepair: 'Repair Shops',
      howFastLabel: 'How fast:',
      under20: 'Under 20 mins',
      under35: 'Under 35 mins',
      under60: 'Any distance (up to 1 hr)',
      foundPrefix: 'Found',
      foundSuffixSingular: 'nearby option (fastest shown first)',
      foundSuffixPlural: 'nearby options (fastest shown first)',
      emptyTitle: (maxEta: number) => `No matching parts found within ${maxEta} minutes`,
      emptyDesc:
        'Try choosing "Any distance" or "All Nearby Areas" above, or try typing a shorter name like "bearing" or "valve".',
      writtenAs: 'Written in their register as:',
      shelf: 'Shelf:',
      minsAway: 'mins away',
      kmFromYou: 'km from you',
      about: 'About ',
      askedStore: 'Asked Store',
      askIfAvailable: 'Ask if Available',
      pickUpOrder: 'Pick Up / Order',
    },
    modal: {
      title: 'Arrange Quick Pickup',
      readyIn: (mins: number) => `Ready in ~${mins} mins`,
      qtyLabel: (max: number) => `How many do you need? (max ${max})`,
      lossLabel: 'Stopped machine loss per hr (₹)',
      whoCollects: 'Who will collect it?',
      modes: {
        'Factory Runner (Own Bike)': {
          label: 'Send my own rider (Fastest)',
          desc: 'Your staff picks it up right away using a 4-digit pickup code.',
        },
        'Hyperlocal Porter Van': {
          label: 'Book a local delivery bike / van',
          desc: 'We call a nearby delivery rider to pick it up and bring it to your gate.',
        },
        'Dealer Express': {
          label: 'Ask the shop to deliver it',
          desc: 'The shop sends their own delivery person to your factory.',
        },
      } satisfies Record<DeliveryMode, { label: string; desc: string }>,
      minsUnit: 'mins',
      otpHelperPrefix: "You'll get two 4-digit codes:",
      otpHelperBold: 'Pickup Code & Delivery Code',
      otpHelperSuffix: '— both buyer and seller must enter their code to close the deal.',
      cancel: 'Cancel',
      confirm: 'Confirm Pickup',
    },
    dispatchPage: {
      pickupsTitle: 'Your Pickups & Deliveries',
      pickupsSub: 'Split by Buyer & Seller · Both 4-digit codes required to close delivery',
      buyerSectionTitle: 'Buyer',
      buyerSectionSub: 'Orders you are buying / receiving (enter Delivery Code on receipt)',
      sellerSectionTitle: 'Seller',
      sellerSectionSub: 'Orders you are fulfilling / handing over (verify Pickup Code at gate)',
      buyerTag: 'Buyer',
      sellerTag: 'Seller',
      emptyBuyer: 'No active or past buyer deals yet.',
      emptySeller: 'No active or past seller deals yet.',
      buyerPrefix: 'Buyer:',
      sellerPrefix: 'Seller:',
      orderPrefix: 'Order',
      fromPrefix: 'From:',
      minsAway: 'mins away',
      pickupCode: 'Pickup Code',
      deliveryCode: 'Delivery Code',
      pickupCodeLabel: 'Seller verifies Pickup Code',
      deliveryCodeLabel: 'Buyer verifies Delivery Code',
      codePlaceholder: '4-digit code',
      verifyBtn: 'Verify',
      verifiedBadge: 'Verified',
      pendingBadge: 'Pending',
      verifiedBy: (who: string) => `Verified by ${who}`,
      bothCodesRequiredHint: 'Verify both Pickup Code & Delivery Code to mark delivered.',
      readyToCloseHint: 'Both codes verified — ready to mark delivered & close deal.',
      awaitingRoleVerify: (side: 'buyer' | 'seller') =>
        side === 'seller'
          ? 'Waiting for Seller to enter Pickup Code'
          : 'Waiting for Buyer to enter Delivery Code',
      codeErrorFormat: 'Enter a valid 4-digit code.',
      steps: {
        requested: 'Requested',
        confirmed_on_shelf: 'Confirmed',
        runner_dispatched: 'On the Way',
        delivered_line_restarted: 'Delivered',
      } satisfies Record<DispatchStatus, string>,
      nextLabels: {
        requested: 'Mark Confirmed',
        confirmed_on_shelf: 'Mark On the Way',
        runner_dispatched: 'Mark Delivered',
        delivered_line_restarted: 'Delivered',
      } satisfies Record<DispatchStatus, string>,
      lossAvoided: 'Loss avoided:',
      partDelivered: 'Deal Closed & Delivered',
      historyTitle: 'Delivery & Pickup History',
      historySub: 'Complete record of every pickup, delivery, code verification, and closed deal',
      historyEmpty: 'No matching delivery records yet.',
      historyFilters: {
        all: 'All',
        buyer: 'Buyer',
        seller: 'Seller',
        completed: 'Completed',
        active: 'Active',
      },
      historyCols: {
        order: 'Order / Part',
        role: 'Role & Parties',
        codes: 'Pickup & Delivery Codes',
        status: 'Status',
        saved: 'Loss Avoided',
        timeline: 'Timeline',
      },
      viewTimeline: 'Show timeline',
      hideTimeline: 'Hide timeline',
      historyCount: (n: number) => `${n} record${n === 1 ? '' : 's'}`,
      checksTitle: 'Availability Checks',
      checksSub: 'Quick replies from nearby stores before you send someone',
      waitingBadge: (n: number) => `${n} Waiting`,
      needQty: (q: number) => `Need ${q}`,
      askedPrefix: 'Asked:',
      statusWaiting: 'Waiting',
      statusHeld: (mins?: number) => `Kept Aside (${mins ?? 45}m)`,
      statusOut: 'Out of Stock',
      replyPrefix: 'Reply:',
      testReplyLabel: 'Test storekeeper reply:',
      yesHaveIt: 'Yes, I Have It',
      outOfStockBtn: 'Out of Stock',
    },
    ingest: {
      heading: 'Share Idle Spare Parts From Your Store',
      subtitle:
        'No special software needed. Upload a basic Excel/CSV file, or paste rough notes from WhatsApp or a paper notebook — we clean it up automatically.',
      uploadBtn: 'Upload Excel / CSV File',
      modeNew: '+ New Factory / Shop',
      modeExisting: 'Existing Factory / Shop',
      newStoreTitle: 'Add a new factory, dealer, or repair shop (appears on the map)',
      fillSampleStore: 'Fill example factory',
      storeNameLabel: 'Factory / Shop Name *',
      storeNamePlaceholder: 'e.g. Bharat Auto Gears Pvt Ltd',
      storeTypeLabel: 'Type',
      storeAreaLabel: 'Industrial Area',
      storePlotLabel: 'Plot / Shop Address',
      storePlotPlaceholder: 'e.g. Plot K-12, Hingna MIDC',
      storeContactLabel: 'Contact Person',
      storeContactPlaceholder: 'e.g. Rajesh Patil',
      storePhoneLabel: 'Phone / WhatsApp',
      storePhonePlaceholder: 'e.g. +91 98231 55410',
      storeDistanceLabel: 'Distance (km)',
      nameRequiredHint: 'Enter a factory or shop name above (or switch to Existing Factory / Shop).',
      viewOnMapBtn: 'View on Area Map →',
      step1: '1. Which factory or shop is this from?',
      step2: '2. Where did this list come from?',
      sourceOptions: {
        whatsapp_note: 'WhatsApp / Text Message',
        spreadsheet_import: 'Basic Excel / CSV Sheet',
        paper_ocr: 'Paper Register / Notebook',
        live_verified: 'Counted on Shelf Today',
      } satisfies Record<DataSourceType, string>,
      tryExample: 'Try an example list:',
      sampleWhatsapp: 'Sample WhatsApp Note',
      sampleExcel: 'Sample Excel Sheet',
      samplePaper: 'Sample Paper Notebook',
      textareaPlaceholder: 'Paste your spare parts list here (one item per line)...',
      foundCount: (n: number) => `Found ${n} parts ready to add below.`,
      addBtn: (n: number) => `Add ${n} Part${n === 1 ? '' : 's'} to Directory`,
      addedBanner: (n: number) =>
        `Added ${n} parts! Go to Find a Part to search them right away.`,
      step3Title: (n: number) => `3. Check What We Understood (${n} items)`,
      step3Hint: "Uncheck any line you don't want to share",
      cols: {
        share: 'Share?',
        partName: 'Part Name',
        partCode: 'Part Code',
        typeShelf: 'Type & Shelf',
        qty: 'Qty',
        note: 'Note',
      },
      originalPrefix: 'Original:',
      byNameOnly: 'By name only',
      about: 'About ',
      pcs: 'pcs',
      buyerConfirm: 'Buyer will confirm',
      readyToShare: 'Ready to share',
    },
    mapGrowth: {
      mapTitle: 'Nearby Factories & Shops Map',
      mapSub: 'Click any circle on the map to see their phone number and spare parts',
      legendPlant: 'Your Plant',
      legendFactory: 'Factory',
      legendDealer: 'Dealer',
      legendRepair: 'Repair Shop',
      zoneHingna: 'HINGNA MIDC (Start Here · 1–3.5 km)',
      zoneMihan: 'MIHAN SEZ (8–10 km)',
      zoneButibori: 'BUTIBORI MIDC (19+ km)',
      yourFactory: 'YOUR FACTORY',
      travelTime: 'Travel Time',
      mins: 'mins',
      kmAway: 'km away',
      replySpeed: 'Reply Speed',
      replyRate: (pct: number) => `${pct}% reply rate`,
      partsHere: (n: number) => `Parts Available Here (${n})`,
      about: 'About ',
      growthTitle: 'How It Starts Small & Grows',
      growthSub:
        'Start with just 10 nearby factories & dealers in one industrial area, then expand.',
      stepLabel: (id: number) => `Step ${id}`,
      members: 'Members',
      avgDelivery: 'Avg Delivery',
      howItWorks: 'How it works in this stage',
      whyItGrows: 'Why it grows:',
      phases: [
        {
          id: 1,
          title: 'Phase 1: Single-Cluster Seed',
          timeframe: 'Weeks 1 – 4',
          footprint: 'Hingna MIDC · Sector J & T-Point',
          nodesCount: '8 Factories + 2 Local Dealers',
          medianEta: '18 mins',
          howItWorks: [
            'Zero ERP required: factories upload messy Excel sheets or WhatsApp photos of paper registers.',
            'Fuzzy matching bridges typos (62O5 vs 6205-2RS) and unit mismatches (2" vs 50mm).',
            'Instant 1-tap availability check confirms shelf stock before sending a bike runner.',
          ],
          unlocksNext:
            'Proves <30 min line-restart speed and builds peer trust among neighboring SMEs.',
        },
        {
          id: 2,
          title: 'Phase 2: Industrial Area Density',
          timeframe: 'Months 2 – 3',
          footprint: 'Full Hingna MIDC + MIHAN SEZ',
          nodesCount: '45 Factories, Dealers & Repair Shops',
          medianEta: '24 mins',
          howItWorks: [
            'Repair shops & rewinders join with tested refurbished motors, VFDs, and contactors.',
            'Local delivery bike/van + 4-digit Pickup Code eliminates procurement paperwork delays.',
            'Idle shelf parts convert into quick cash for neighboring factories.',
          ],
          unlocksNext:
            'High local fill-rate (>78%) attracts regional distributors and cross-zone logistics.',
        },
        {
          id: 3,
          title: 'Phase 3: Multi-Belt Federation',
          timeframe: 'Months 4 – 12',
          footprint: 'Nagpur (Hingna–MIHAN–Butibori) → Pune & Nashik MIDCs',
          nodesCount: '250+ Nodes across 4 Industrial Belts',
          medianEta: '32 mins (intra-belt)',
          howItWorks: [
            'Cross-belt fallback when a rare VFD or PLC module is unavailable nearby.',
            'Optional Tally/Zoho/ERP connector for larger plants while keeping paper/CSV onboarding for SMEs.',
            'Fast-confirming stores get priority visibility during machine breakdowns.',
          ],
          unlocksNext:
            'Replicable cluster-in-a-box playbook for every MIDC, GIDC, and industrial hub in India.',
        },
      ],
    },
  },

  mr: {
    appName: 'SparePulse (स्पेअरपल्स)',
    appTagline: 'जवळच्या कारखान्यातील सुटे भाग काही मिनिटांत शोधा · MIDC आणि MIHAN',
    downtimeSaved: 'वाचलेला खर्च:',
    reset: 'रीसेट',
    signOut: 'बाहेर पडा',
    theme: {
      light: 'लाइट',
      dark: 'डार्क',
      toDark: 'डार्क थीम चालू करा',
      toLight: 'लाइट थीम चालू करा',
    },
    sync: {
      live: 'लाइव्ह सिंक',
      syncing: 'सिंक होत आहे...',
      offline: 'पुन्हा जोडत आहे',
      errorTitle: 'सिंक अडचण',
    },
    auth: {
      title: 'SparePulse नेटवर्कमध्ये लॉग इन करा',
      subtitle:
        'मशीन बंद आहे का? जवळच्या कारखाने, डीलर आणि दुरुस्ती दुकानांमधील अचूक स्पेअर पार्ट काही मिनिटांत शोधा आणि त्वरित मिळवा.',
      tabSignIn: 'लॉग इन',
      tabRegister: 'नवीन कारखाना / दुकान नोंदणी',
      emailLabel: 'ईमेल पत्ता',
      passwordLabel: 'पासवर्ड',
      nameLabel: 'तुमचे पूर्ण नाव',
      storeNameLabel: 'कारखाना / दुकानाचे नाव',
      storeTypeLabel: 'प्रकार',
      storeAreaLabel: 'औद्योगिक परिसर',
      storePlotLabel: 'प्लॉट / दुकानाचा पत्ता',
      storePhoneLabel: 'फोन / WhatsApp',
      submitSignIn: 'लॉग इन करा',
      submitRegister: 'खाते तयार करा व सामील व्हा',
      submitting: 'कृपया थांबा...',
      demoTitle: 'झटपट डेमो खाती (लॉग इन करण्यासाठी क्लिक करा)',
      networkStats: (nodes: number, listings: number, orders: number) =>
        `${nodes} सक्रिय केंद्रे · ${listings} पार्ट सिंक केले · ${orders} ऑर्डर`,
      roleAdmin: 'क्लस्टर ॲडमिन',
      roleMember: 'स्टोअर खाते',
    },
    nav: {
      finder: 'पार्ट शोधा',
      ingest: 'शिल्लक स्टॉक टाका',
      dispatch: 'ऑर्डर आणि उत्तरे',
      growth: 'परिसर नकाशा व योजना',
      analytics: 'क्लस्टर विश्लेषण',
    },
    analyticsPage: {
      heading: 'क्लस्टर विश्लेषण आणि क्षमता',
      subtitle:
        'MIDC आणि MIHAN मधील लाइव्ह स्टॉक मूल्य, क्षेत्रनिहाय क्षमता, डेटा विश्वासार्हता आणि शाखांची माहिती.',
      kpiBranches: 'सक्रिय शाखा',
      kpiSkus: 'उपलब्ध SKUs',
      kpiUnits: 'एकूण नग',
      kpiValue: 'स्टॉक मूल्य',
      kpiCapacity: 'दैनिक क्षमता',
      kpiOrdersPerDay: 'ऑर्डर / दिवस',
      kpiSaved: 'वाचलेला खर्च',
      kpiActiveOrders: 'सक्रिय ऑर्डर',
      zoneTitle: 'परिसरानुसार स्टॉक व सरासरी वेळ',
      categoryTitle: 'प्रकारानुसार स्टॉक',
      sourceTitle: 'डेटा स्रोतांची विश्वासार्हता',
      branchesTitle: 'कारखाना आणि डीलर शाखा यादी',
      branchesSub: 'शाखा कोड, शिफ्ट वेळ, उत्तर दर आणि स्टॉक मूल्य',
      cols: {
        branch: 'शाखा / कोड',
        zone: 'परिसर',
        shift: 'शिफ्ट वेळ',
        skus: 'SKUs / नग',
        value: 'मूल्य (₹)',
        response: 'उत्तर दर',
      },
      originLabel: 'तुमचे ठिकाण:',
      useMyLocation: 'GPS वापरा',
      gpsActive: 'GPS ठिकाण',
      gpsUnavailable: 'GPS उपलब्ध नाही — निवडलेला परिसर वापरत आहोत.',
    },
    toasts: {
      pingSentTitle: (nodeName: string) => `${nodeName} यांना संदेश पाठवला`,
      pingSentSub: (contact: string, mins: number) =>
        `${contact} साधारण ~${mins} मिनिटांत उत्तर देतात.`,
      dispatchTitle: (otp: string, deliveryOtp?: string) =>
        deliveryOtp
          ? `पिकअप ${otp} · डिलिव्हरी ${deliveryOtp}`
          : `पिकअप निश्चित · कोड ${otp}`,
      dispatchSub: (mins: number, nodeName: string) =>
        `${nodeName} येथून ~${mins} मिनिटांत तयार. व्यवहार पूर्ण करण्यासाठी दोन्ही ४-अंकी कोड आवश्यक आहेत.`,
      codeVerifiedTitle: (type: 'pickup' | 'delivery') =>
        type === 'pickup' ? 'पिकअप कोड तपासला गेला' : 'डिलिव्हरी कोड तपासला गेला',
      codeVerifiedSub: (id: string, bothDone: boolean) =>
        bothDone
          ? `ऑर्डर ${id}: दोन्ही बाजूंची खात्री झाली — आता डिलिव्हरी पूर्ण करू शकता.`
          : `ऑर्डर ${id}: दुसऱ्या बाजूच्या ४-अंकी कोडची प्रतीक्षा आहे.`,
      publishedTitle: (count: number, nodeName?: string) =>
        nodeName
          ? `${nodeName} व ${count} सुटे भाग जोडले`
          : `${count} सुटे भाग यादीत जोडले`,
      publishedSub: 'परिसर नकाशावर दिसत आहेत आणि "पार्ट शोधा" मधून शोधता येतात.',
      resetTitle: 'डेमो रीसेट केला',
      resetSub: 'हिंगणा MIDC, MIHAN आणि बुटीबोरीची नमुना यादी पुन्हा भरली.',
    },
    finder: {
      heading: 'तुम्हाला कोणता सुटा भाग (स्पेअर पार्ट) हवा आहे?',
      subtitle:
        'पार्टचे नाव, नंबर किंवा माप टाईप करा — स्पेलिंग चुकले किंवा कच्ची नोंद असली तरी चालेल.',
      urgentOn: 'मशीन बंद आहे: तातडीचा मोड चालू',
      urgentOff: 'सामान्य शोध',
      placeholder: 'उदाहरण: 6205 bearing, 2 inch valve, omron sensor...',
      clear: 'पुसा',
      trySearching: 'हे शोधून पहा:',
      examples: [
        { query: '6205 bearing', label: '6205 bearing', note: 'सामान्य बेअरिंग' },
        { query: '62O5 2rs', label: '62O5 2rs', note: 'चूक असली तरी सापडेल' },
        { query: '2 inch ball valve', label: '2 inch ball valve', note: '50mm सुद्धा जुळते' },
        { query: 'omron sensor', label: 'omron sensor', note: 'थोडक्यात नाव' },
        { query: 'B52 belt', label: 'B52 belt', note: 'व्ही-बेल्ट' },
      ],
      areaLabel: 'परिसर:',
      allAreas: 'सर्व जवळचे परिसर',
      fromLabel: 'कोणाकडून:',
      fromAll: 'सर्व ठिकाणे (कारखाने व दुकाने)',
      fromFactory: 'जवळचे कारखाने',
      fromDealer: 'स्थानिक डीलर',
      fromRepair: 'दुरुस्ती दुकाने',
      howFastLabel: 'किती वेळात:',
      under20: '२० मिनिटांच्या आत',
      under35: '३५ मिनिटांच्या आत',
      under60: 'कोणतेही अंतर (१ तासापर्यंत)',
      foundPrefix: 'सापडले:',
      foundSuffixSingular: 'जवळचा पर्याय (सर्वात जलद प्रथम)',
      foundSuffixPlural: 'जवळचे पर्याय (सर्वात जलद प्रथम)',
      emptyTitle: (maxEta: number) => `${maxEta} मिनिटांच्या आत कोणताही जुळणारा पार्ट सापडला नाही`,
      emptyDesc:
        'वर "कोणतेही अंतर" किंवा "सर्व जवळचे परिसर" निवडा, किंवा "bearing" / "valve" असे छोटे नाव टाईप करा.',
      writtenAs: 'त्यांच्या वहीत / यादीत असे लिहिले आहे:',
      shelf: 'रॅक / शेल्फ:',
      minsAway: 'मि. अंतरावर',
      kmFromYou: 'किमी तुमच्यापासून',
      about: 'सुमारे ',
      askedStore: 'दुकानाला विचारले',
      askIfAvailable: 'उपलब्ध आहे का विचारा',
      pickUpOrder: 'मागवा / घ्या',
    },
    modal: {
      title: 'तातडीने पिकअप ठरवा',
      readyIn: (mins: number) => `~${mins} मिनिटांत तयार`,
      qtyLabel: (max: number) => `किती नग हवे आहेत? (कमाल ${max})`,
      lossLabel: 'मशीन बंद राहिल्याचा प्रति तास तोटा (₹)',
      whoCollects: 'पार्ट कोण आणणार?',
      modes: {
        'Factory Runner (Own Bike)': {
          label: 'माझा स्वतःचा माणूस पाठवा (सर्वात जलद)',
          desc: 'तुमचा कामगार ४-अंकी पिकअप कोड दाखवून लगेच पार्ट घेऊन येईल.',
        },
        'Hyperlocal Porter Van': {
          label: 'जवळची डिलिव्हरी बाईक / व्हॅन बोलवा',
          desc: 'जवळचा डिलिव्हरी रायडर दुकानातून पार्ट उचलून तुमच्या गेटवर आणेल.',
        },
        'Dealer Express': {
          label: 'दुकानालाच पाठवायला सांगा',
          desc: 'दुकानदार त्यांचा स्वतःचा डिलिव्हरी माणूस कारखान्यात पाठवेल.',
        },
      } satisfies Record<DeliveryMode, { label: string; desc: string }>,
      minsUnit: 'मि.',
      otpHelperPrefix: 'तुम्हाला दोन ४-अंकी कोड मिळतील:',
      otpHelperBold: 'पिकअप कोड आणि डिलिव्हरी कोड',
      otpHelperSuffix: '— व्यवहार बंद करण्यासाठी खरेदीदार व विक्रेता दोघांनीही कोड टाकणे आवश्यक आहे.',
      cancel: 'रद्द करा',
      confirm: 'पिकअप निश्चित करा',
    },
    dispatchPage: {
      pickupsTitle: 'तुमचे पिकअप आणि डिलिव्हरी',
      pickupsSub: 'खरेदीदार व विक्रेता विभाग · व्यवहार पूर्ण करण्यासाठी दोन्ही ४-अंकी कोड आवश्यक',
      buyerSectionTitle: 'खरेदीदार (Buyer)',
      buyerSectionSub: 'तुम्ही खरेदी केलेल्या / मागवलेल्या ऑर्डर (मिळाल्यावर डिलिव्हरी कोड टाका)',
      sellerSectionTitle: 'विक्रेता (Seller)',
      sellerSectionSub: 'तुम्ही पाठवत असलेल्या ऑर्डर (गेटवर पिकअप कोड तपासा)',
      buyerTag: 'खरेदीदार (Buyer)',
      sellerTag: 'विक्रेता (Seller)',
      emptyBuyer: 'अद्याप कोणतीही खरेदीदार ऑर्डर नाही.',
      emptySeller: 'अद्याप कोणतीही विक्रेता ऑर्डर नाही.',
      buyerPrefix: 'खरेदीदार:',
      sellerPrefix: 'विक्रेता:',
      orderPrefix: 'ऑर्डर',
      fromPrefix: 'येथून:',
      minsAway: 'मि. अंतरावर',
      pickupCode: 'पिकअप कोड',
      deliveryCode: 'डिलिव्हरी कोड',
      pickupCodeLabel: 'विक्रेता पिकअप कोड तपासेल',
      deliveryCodeLabel: 'खरेदीदार डिलिव्हरी कोड तपासेल',
      codePlaceholder: '४-अंकी कोड',
      verifyBtn: 'तपासा',
      verifiedBadge: 'तपासलेले',
      pendingBadge: 'प्रलंबित',
      verifiedBy: (who: string) => `${who} यांनी तपासले`,
      bothCodesRequiredHint: 'डिलिव्हरी पूर्ण करण्यासाठी पिकअप आणि डिलिव्हरी दोन्ही कोड तपासणे आवश्यक आहे.',
      readyToCloseHint: 'दोन्ही कोड तपासले — डिलिव्हरी पूर्ण करण्यास तयार.',
      awaitingRoleVerify: (side: 'buyer' | 'seller') =>
        side === 'seller'
          ? 'विक्रेत्याकडून पिकअप कोडची प्रतीक्षा'
          : 'खरेदीदाराकडून डिलिव्हरी कोडची प्रतीक्षा',
      codeErrorFormat: 'वैध ४-अंकी कोड टाका.',
      steps: {
        requested: 'विनंती केली',
        confirmed_on_shelf: 'खात्री झाली',
        runner_dispatched: 'वाटेत आहे',
        delivered_line_restarted: 'मिळाले',
      } satisfies Record<DispatchStatus, string>,
      nextLabels: {
        requested: 'खात्री झाली नोंदवा',
        confirmed_on_shelf: 'वाटेत आहे नोंदवा',
        runner_dispatched: 'मिळाले नोंदवा',
        delivered_line_restarted: 'मिळाले',
      } satisfies Record<DispatchStatus, string>,
      lossAvoided: 'वाचलेला तोटा:',
      partDelivered: 'व्यवहार पूर्ण व पार्ट मिळाला',
      historyTitle: 'डिलिव्हरी व पिकअप इतिहास',
      historySub: 'प्रत्येक पिकअप, डिलिव्हरी, कोड पडताळणी आणि पूर्ण झालेल्या व्यवहारांची संपूर्ण नोंद',
      historyEmpty: 'जुळणारा कोणताही डिलिव्हरी इतिहास नाही.',
      historyFilters: {
        all: 'सर्व',
        buyer: 'खरेदीदार',
        seller: 'विक्रेता',
        completed: 'पूर्ण',
        active: 'सक्रिय',
      },
      historyCols: {
        order: 'ऑर्डर / पार्ट',
        role: 'भूमिका व पक्ष',
        codes: 'पिकअप व डिलिव्हरी कोड',
        status: 'स्थिती',
        saved: 'वाचलेला तोटा',
        timeline: 'घटनाक्रम',
      },
      viewTimeline: 'घटनाक्रम पहा',
      hideTimeline: 'घटनाक्रम लपवा',
      historyCount: (n: number) => `${n} नोंदी`,
      checksTitle: 'स्टॉक उपलब्धता चौकशी',
      checksSub: 'माणूस पाठवण्यापूर्वी जवळच्या दुकानांची झटपट उत्तरे',
      waitingBadge: (n: number) => `${n} प्रतीक्षेत`,
      needQty: (q: number) => `गरज: ${q}`,
      askedPrefix: 'विचारले:',
      statusWaiting: 'प्रतीक्षेत',
      statusHeld: (mins?: number) => `बाजूला ठेवले (${mins ?? 45}मि.)`,
      statusOut: 'स्टॉक संपला',
      replyPrefix: 'उत्तर:',
      testReplyLabel: 'दुकानदाराचे उत्तर तपासा (डेमो):',
      yesHaveIt: 'हो, माझ्याकडे आहे',
      outOfStockBtn: 'स्टॉक नाही',
    },
    ingest: {
      heading: 'तुमच्या स्टोअरमधील शिल्लक सुटे भाग शेअर करा',
      subtitle:
        'कोणत्याही महागड्या सॉफ्टवेअरची गरज नाही. साधी Excel/CSV फाईल अपलोड करा, किंवा WhatsApp व कागदी वहीतील नोंदी पेस्ट करा — आम्ही त्या आपोआप व्यवस्थित करतो.',
      uploadBtn: 'Excel / CSV फाईल अपलोड करा',
      modeNew: '+ नवीन कारखाना / दुकान',
      modeExisting: 'आधीपासून असलेला कारखाना / दुकान',
      newStoreTitle: 'नवीन कारखाना, डीलर किंवा दुरुस्ती दुकान जोडा (नकाशावर लगेच दिसेल)',
      fillSampleStore: 'नमुना माहिती भरा',
      storeNameLabel: 'कारखाना / दुकानाचे नाव *',
      storeNamePlaceholder: 'उदा. भारत ऑटो गिअर्स प्रा. लि.',
      storeTypeLabel: 'प्रकार',
      storeAreaLabel: 'औद्योगिक परिसर',
      storePlotLabel: 'प्लॉट / दुकानाचा पत्ता',
      storePlotPlaceholder: 'उदा. प्लॉट K-12, हिंगणा MIDC',
      storeContactLabel: 'संपर्क व्यक्ती',
      storeContactPlaceholder: 'उदा. राजेश पाटील',
      storePhoneLabel: 'फोन / WhatsApp नंबर',
      storePhonePlaceholder: 'उदा. +91 98231 55410',
      storeDistanceLabel: 'अंतर (किमी)',
      nameRequiredHint: 'कृपया वर कारखान्याचे किंवा दुकानाचे नाव टाका (किंवा आधीचा कारखाना निवडा).',
      viewOnMapBtn: 'नकाशावर पहा →',
      step1: '१. ही यादी कोणत्या कारखान्याची किंवा दुकानाची आहे?',
      step2: '२. ही यादी कोठून घेतली आहे?',
      sourceOptions: {
        whatsapp_note: 'व्हॉट्सॲप / साधा मेसेज',
        spreadsheet_import: 'साधी Excel / CSV शीट',
        paper_ocr: 'कागदी नोंदवही / रजिस्टर',
        live_verified: 'आज शेल्फवर मोजलेले',
      } satisfies Record<DataSourceType, string>,
      tryExample: 'नमुना यादी वापरून पहा:',
      sampleWhatsapp: 'नमुना WhatsApp नोंद',
      sampleExcel: 'नमुना Excel शीट',
      samplePaper: 'नमुना कागदी वही',
      textareaPlaceholder: 'तुमची सुट्या भागांची यादी येथे पेस्ट करा (प्रत्येक ओळीवर एक)...',
      foundCount: (n: number) => `खाली जोडण्यासाठी ${n} सुटे भाग तयार आहेत.`,
      addBtn: (n: number) => `${n} पार्ट यादीत जोडा`,
      addedBanner: (n: number) =>
        `${n} पार्ट जोडले गेले! लगेच शोधण्यासाठी "पार्ट शोधा" टॅबवर जा.`,
      step3Title: (n: number) => `३. आम्ही ओळखलेली माहिती तपासा (${n} नोंदी)`,
      step3Hint: 'जी ओळ शेअर करायची नसेल तिची खूण काढा',
      cols: {
        share: 'शेअर?',
        partName: 'पार्टचे नाव',
        partCode: 'पार्ट कोड',
        typeShelf: 'प्रकार व शेल्फ',
        qty: 'संख्या',
        note: 'टीप',
      },
      originalPrefix: 'मूळ नोंद:',
      byNameOnly: 'फक्त नावावरून',
      about: 'सुमारे ',
      pcs: 'नग',
      buyerConfirm: 'खरेदीदार खात्री करेल',
      readyToShare: 'शेअर करण्यासाठी तयार',
    },
    mapGrowth: {
      mapTitle: 'जवळचे कारखाने आणि दुकानांचा नकाशा',
      mapSub: 'फोन नंबर आणि उपलब्ध सुटे भाग पाहण्यासाठी नकाशावरील कोणत्याही वर्तुळावर क्लिक करा',
      legendPlant: 'तुमचा कारखाना',
      legendFactory: 'कारखाना',
      legendDealer: 'डीलर',
      legendRepair: 'दुरुस्ती दुकान',
      zoneHingna: 'हिंगणा MIDC (सुरुवात येथे · १–३.५ किमी)',
      zoneMihan: 'मिहान SEZ (८–१० किमी)',
      zoneButibori: 'बुटीबोरी MIDC (१९+ किमी)',
      yourFactory: 'तुमचा कारखाना',
      travelTime: 'प्रवास वेळ',
      mins: 'मिनिटे',
      kmAway: 'किमी अंतर',
      replySpeed: 'उत्तराचा वेग',
      replyRate: (pct: number) => `${pct}% उत्तर दर`,
      partsHere: (n: number) => `येथे उपलब्ध पार्ट (${n})`,
      about: 'सुमारे ',
      growthTitle: 'लहान सुरुवात आणि पुढील विस्तार',
      growthSub:
        'एका औद्योगिक क्षेत्रातील फक्त १० जवळच्या कारखाने व डीलरपासून सुरुवात करा आणि पुढे वाढवा.',
      stepLabel: (id: number) => `टप्पा ${id}`,
      members: 'सदस्य',
      avgDelivery: 'सरासरी वेळ',
      howItWorks: 'या टप्प्यात काम कसे चालते',
      whyItGrows: 'पुढे का वाढते:',
      phases: [
        {
          id: 1,
          title: 'टप्पा १: एका क्लस्टरमधून सुरुवात',
          timeframe: 'आठवडे १ – ४',
          footprint: 'हिंगणा MIDC · सेक्टर J आणि T-Point',
          nodesCount: '८ कारखाने + २ स्थानिक डीलर',
          medianEta: '१८ मिनिटे',
          howItWorks: [
            'ERP ची गरज नाही: कारखाने साध्या Excel शीट किंवा कागदी वहीतील WhatsApp नोंदी टाकतात.',
            'चुकलेले स्पेलिंग (62O5 किंवा 6205-2RS) आणि मापातील फरक (2" किंवा 50mm) आपोआप जुळतात.',
            'माणूस पाठवण्याआधी १-टॅपने शेल्फवरील स्टॉकची खात्री होते.',
          ],
          unlocksNext:
            '३० मिनिटांत मशीन पुन्हा चालू करून दाखवते आणि शेजारच्या उद्योगांत विश्वास निर्माण होतो.',
        },
        {
          id: 2,
          title: 'टप्पा २: संपूर्ण औद्योगिक क्षेत्रातील जाळे',
          timeframe: 'महिने २ – ३',
          footprint: 'पूर्ण हिंगणा MIDC + मिहान SEZ',
          nodesCount: '४५ कारखाने, डीलर आणि दुरुस्ती दुकाने',
          medianEta: '२४ मिनिटे',
          howItWorks: [
            'मोटर रिवाइंडिंग व दुरुस्ती दुकाने तपासलेल्या मोटर्स, VFD आणि कॉन्टॅक्टरसह जोडली जातात.',
            'स्थानिक डिलिव्हरी बाईक/व्हॅन + ४-अंकी पिकअप कोडमुळे खरेदीच्या कागदपत्रांचा वेळ वाचतो.',
            'पडून राहिलेला शिल्लक स्टॉक शेजारच्या कारखान्यांना देऊन रोख रक्कम मिळते.',
          ],
          unlocksNext:
            'स्थानिक पातळीवर ७८%+ पार्ट मिळाल्याने मोठे वितरक आणि वाहतूकदारही जोडले जातात.',
        },
        {
          id: 3,
          title: 'टप्पा ३: अनेक औद्योगिक पट्ट्यांचे जाळे',
          timeframe: 'महिने ४ – १२',
          footprint: 'नागपूर (हिंगणा–मिहान–बुटीबोरी) → पुणे आणि नाशिक MIDC',
          nodesCount: '४ औद्योगिक पट्ट्यांत २५०+ केंद्रे',
          medianEta: '३२ मिनिटे (पट्ट्यांतर्गत)',
          howItWorks: [
            'एखादा दुर्मिळ VFD किंवा PLC पार्ट जवळ नसेल तर शेजारच्या पट्ट्यातून त्वरित मिळतो.',
            'मोठ्या कारखान्यांसाठी Tally/Zoho/ERP जोडणी, तर लहान उद्योगांसाठी कागद/CSV सुविधा कायम.',
            'जलद उत्तर देणाऱ्या दुकानांना मशीन बंद पडल्यास प्राधान्य दिले जाते.',
          ],
          unlocksNext:
            'भारतातील प्रत्येक MIDC, GIDC आणि औद्योगिक वसाहतीत सहज राबवता येण्याजोगे मॉडेल.',
        },
      ],
    },
  },
} as const;

export function translateNodeType(lang: Language, type: NodeType): string {
  if (lang === 'en') return type;
  const map: Record<NodeType, string> = {
    'Factory Store': 'कारखाना स्टोअर',
    'Local Dealer': 'स्थानिक डीलर',
    'Repair Shop': 'दुरुस्ती दुकान',
  };
  return map[type];
}

export function translateZone(lang: Language, zone: IndustrialZone): string {
  if (lang === 'en') return zone;
  const map: Record<IndustrialZone, string> = {
    'Hingna MIDC': 'हिंगणा MIDC',
    'MIHAN SEZ': 'मिहान SEZ',
    'Butibori MIDC': 'बुटीबोरी MIDC',
  };
  return map[zone];
}

export function translateCategory(lang: Language, category: PartCategory): string {
  if (lang === 'en') return category;
  const map: Record<PartCategory, string> = {
    Bearing: 'बेअरिंग',
    Sensor: 'सेन्सर',
    'Belt & Pulley': 'बेल्ट व पुली',
    'Valve & Pneumatic': 'व्हॉल्व्ह व न्यूमॅटिक',
    'Motor & Drive': 'मोटर व ड्राईव्ह',
    'Electrical & Switchgear': 'इलेक्ट्रिकल व स्विचगियर',
    Other: 'इतर',
  };
  return map[category];
}

export function translateCondition(
  lang: Language,
  condition: SparePartListing['condition']
): string {
  if (lang === 'en') return condition;
  const map: Record<SparePartListing['condition'], string> = {
    'New Sealed': 'नवीन सीलबंद',
    'Surplus Unused': 'शिल्लक (न वापरलेला)',
    'Tested Working': 'तपासलेले व चालू',
    Unverified: 'खात्री केलेली नाही',
  };
  return map[condition];
}

export function translateDataSourceBadge(
  lang: Language,
  source: DataSourceType
): { text: string; badgeClass: string } {
  const styles: Record<DataSourceType, string> = {
    live_verified: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    spreadsheet_import: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    whatsapp_note: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
    paper_ocr: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  };
  const enText: Record<DataSourceType, string> = {
    live_verified: 'Checked today',
    spreadsheet_import: 'From Excel sheet (confirm stock)',
    whatsapp_note: 'From WhatsApp note',
    paper_ocr: 'From paper notebook (please confirm)',
  };
  const mrText: Record<DataSourceType, string> = {
    live_verified: 'आज तपासलेले',
    spreadsheet_import: 'एक्सेल शीटवरून (खात्री करा)',
    whatsapp_note: 'व्हॉट्सॲप संदेशावरून',
    paper_ocr: 'कागदी वहीवरून (कृपया खात्री करा)',
  };
  return {
    text: lang === 'mr' ? mrText[source] : enText[source],
    badgeClass: styles[source],
  };
}

export function translateMatchReason(lang: Language, reason: string): string {
  const aliasMatch = reason.match(/^Dimension alias \((.+)\)$/i);
  if (aliasMatch && aliasMatch[1]) {
    const label = aliasMatch[1].trim();
    return lang === 'mr'
      ? `समान मापाशी जुळले (${label})`
      : `Matches equivalent size (${label})`;
  }

  if (lang === 'en') {
    if (reason.startsWith('Exact SKU')) return 'Exact part number match';
    if (
      reason.startsWith('Normalized SKU') ||
      reason.startsWith('Extracted SKU') ||
      reason.startsWith('Typo/OCR')
    ) {
      return 'Matched even with spelling/format difference';
    }
    if (reason.startsWith('Partial SKU')) return 'Partial part number match';
    if (reason.startsWith('Matched: ')) {
      return `Matched terms: ${reason.slice('Matched: '.length)}`;
    }
    return 'Matches description';
  }

  if (reason.startsWith('Exact SKU')) return 'पार्ट नंबर तंतोतंत जुळला';
  if (
    reason.startsWith('Normalized SKU') ||
    reason.startsWith('Extracted SKU') ||
    reason.startsWith('Typo/OCR')
  ) {
    return 'स्पेलिंग किंवा फॉरमॅटमध्ये फरक असूनही जुळले';
  }
  if (reason.startsWith('Partial SKU')) return 'अर्ध्या पार्ट नंबरशी जुळले';
  if (reason.startsWith('Matched: ')) {
    return `जुळणारे शब्द: ${reason.slice('Matched: '.length)}`;
  }
  return 'वर्णनाशी जुळते';
}

export function translateMatchDetail(lang: Language, detail: MatchDetail): string {
  if (lang === 'en') {
    switch (detail.kind) {
      case 'all_stock':
        return 'All local stock';
      case 'exact_sku':
        return `Exact code: ${detail.sku}`;
      case 'normalized_sku':
        return detail.ocrFixed
          ? `OCR/typo fix: ${detail.query} → ${detail.matchedSku}`
          : `Format normalized: ${detail.query} → ${detail.matchedSku}`;
      case 'partial_sku':
        return `Partial code: ${detail.matchedSku}`;
      case 'dimension_alias':
        return `Equivalent size: ${detail.queryUnit} ↔ ${detail.listingUnit} (${detail.groupLabel})`;
      case 'synonym_or_text':
        return detail.matchedTerms.length > 0
          ? `Matched: ${detail.matchedTerms.join(', ')}`
          : 'Matches description';
    }
  }

  switch (detail.kind) {
    case 'all_stock':
      return 'सर्व स्थानिक स्टॉक';
    case 'exact_sku':
      return `तंतोतंत कोड: ${detail.sku}`;
    case 'normalized_sku':
      return detail.ocrFixed
        ? `अक्षर/टायपो सुधारणा: ${detail.query} → ${detail.matchedSku}`
        : `फॉरमॅट जुळणी: ${detail.query} → ${detail.matchedSku}`;
    case 'partial_sku':
      return `अर्धा कोड: ${detail.matchedSku}`;
    case 'dimension_alias':
      return `समान माप: ${detail.queryUnit} ↔ ${detail.listingUnit} (${detail.groupLabel})`;
    case 'synonym_or_text':
      return detail.matchedTerms.length > 0
        ? `जुळले: ${detail.matchedTerms.join(', ')}`
        : 'वर्णनाशी जुळते';
  }
}
