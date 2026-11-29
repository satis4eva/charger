/** Plain-English EV charging guides. Each section is a heading and paragraphs (a leading "- " makes a bullet). */
export type Guide = { slug: string; title: string; summary: string; sections: Array<{ h: string; p: string[] }> };

export const GUIDES: Guide[] = [
  {
    slug: 'ev-connector-types',
    title: 'EV connector types explained',
    summary: 'Type 2, CCS, CHAdeMO and the rest: which plug your car uses and what to look for on the map.',
    sections: [
      {
        h: 'The short version',
        p: [
          'Almost every electric car sold in the UK uses a Type 2 plug for slower AC charging and a CCS plug for rapid DC charging. If you know those two, you can use nearly every charger in the country.',
        ],
      },
      {
        h: 'Type 2',
        p: [
          'The standard plug for home chargers, workplaces, car parks and lamp-post chargers. It carries AC power, usually 7 kW at home and up to 22 kW on some public posts, although many cars can only take 7 or 11 kW on AC.',
          '- **Type 2 socket (untethered):** there is no cable attached, so you bring your own Type 2 cable. Keep one in the boot.',
          '- **Type 2 tethered:** the cable is fixed to the charger. Just plug it into the car.',
        ],
      },
      {
        h: 'CCS (Combined Charging System)',
        p: [
          'CCS adds two large DC pins under a Type 2 socket. It is the rapid and ultra-rapid standard in the UK and Europe, and the cable is always attached to the charger. Most new EVs, including Teslas sold in the UK, charge on CCS.',
        ],
      },
      {
        h: 'CHAdeMO',
        p: [
          'An older Japanese rapid standard used by the first-generation Nissan Leaf and a few other models. Fewer new chargers include it, so CHAdeMO drivers should check the map before setting off.',
        ],
      },
      {
        h: 'Type 1 and three-pin',
        p: [
          'Type 1 appears on some older imports and early plug-in hybrids; adaptors to Type 2 are common. A normal three-pin plug works as a last resort at around 2–2.3 kW, using the cable that came with the car, but it is very slow and should not be run through an extension lead.',
        ],
      },
      {
        h: 'Using the EVShare map',
        p: [
          'Use the connector filter on the map to show only chargers that fit your car. Neighbour chargers listed as “Type 2 socket” need your own cable; public rapid chargers always have their cables attached.',
        ],
      },
    ],
  },
  {
    slug: 'ev-charging-speeds',
    title: 'Charging speeds: slow, fast, rapid and ultra-rapid',
    summary: 'What kW means, how the speed bands compare and why your car decides how fast it really charges.',
    sections: [
      {
        h: 'kW and kWh',
        p: [
          'kW (kilowatts) is how fast power flows. kWh (kilowatt-hours) is how much energy ends up in the battery. A 7 kW charger running for one hour adds about 7 kWh.',
        ],
      },
      {
        h: 'The four speed bands',
        p: [
          '- **Slow (under 7 kW):** three-pin sockets and older posts. Best overnight.',
          '- **Fast (7–22 kW):** home chargers, lamp posts, supermarkets and car parks. A few hours tops up most cars.',
          '- **Rapid (25–99 kW):** DC chargers at service stations and hubs. Roughly 30–60 minutes for a big top-up.',
          '- **Ultra-rapid (100 kW+):** the newest motorway and hub chargers. Many cars add 100+ miles in around 20 minutes.',
        ],
      },
      {
        h: 'Your car sets the limit',
        p: [
          'A charger only delivers what the car will accept. If your car takes 7 kW on AC, a 22 kW post still gives you 7 kW. The same goes for rapid charging: a car rated at 50 kW will not go faster on a 350 kW charger.',
        ],
      },
      {
        h: 'The 10–80% rule',
        p: [
          'Rapid charging is fastest when the battery is low and slows down sharply above about 80% to protect the battery. On a journey it is usually quicker to charge from around 10% to 80% and stop again later than to wait for 100%.',
        ],
      },
    ],
  },
  {
    slug: 'how-long-to-charge-an-ev',
    title: 'How long does it take to charge an electric car?',
    summary: 'A simple way to work it out for any car and charger, with worked examples.',
    sections: [
      {
        h: 'The quick sum',
        p: [
          'Time in hours ≈ energy you need (kWh) ÷ the slower of the charger’s speed and your car’s maximum (kW). Add about 10% for losses on AC charging.',
        ],
      },
      {
        h: 'Worked examples',
        p: [
          '- **Overnight at a neighbour’s 7 kW charger:** adding 35 kWh takes about 5½ hours.',
          '- **Lamp post at 5 kW:** the same 35 kWh takes about 7½ hours, which is fine overnight.',
          '- **Rapid at 50 kW, 10–80% of a 60 kWh battery:** that is 42 kWh, so roughly 50–60 minutes as the speed tapers.',
        ],
      },
      {
        h: 'Things that slow it down',
        p: [
          'Cold batteries charge more slowly, especially on rapid chargers in winter. Shared rapid units can split power between two cars. Many cars warm the battery automatically if you set the charger as your sat-nav destination.',
        ],
      },
    ],
  },
  {
    slug: 'public-charging-costs',
    title: 'What public EV charging costs, and how to pay less',
    summary: 'How public chargers are priced, why rapid charging costs more and the cheaper alternatives.',
    sections: [
      {
        h: 'How public chargers charge you',
        p: [
          'Most UK public chargers price per kWh. Some add a connection fee, and many add overstay or idle fees if you stay plugged in after charging finishes. Newer chargers must accept contactless card payment, and many networks offer cheaper rates through their own app or subscription.',
        ],
      },
      {
        h: 'Why rapid charging costs more',
        p: [
          'Rapid and ultra-rapid chargers are expensive to build and connect to the grid, so they cost more per kWh than slower posts. Public charging also carries 20% VAT, while home electricity carries 5%. Expect to pay several times your home rate at the fastest chargers.',
        ],
      },
      {
        h: 'Checking the price',
        p: [
          'Where a network publishes its price, we show it on the charge point page. Prices change often, so always check the charger screen or the operator’s app before you plug in.',
        ],
      },
      {
        h: 'Cheaper ways to charge',
        p: [
          '- Charge slowly where you can: lamp posts and car-park chargers usually cost less than rapids.',
          '- Book a neighbour’s home charger on EVShare. Hosts set their own price, usually well below rapid rates.',
          '- Use rapid charging for journeys, and slower charging for everyday top-ups.',
        ],
      },
    ],
  },
  {
    slug: 'charging-without-a-driveway',
    title: 'How to charge an EV without a driveway',
    summary: 'Your options if you live in a flat or terrace with on-street parking.',
    sections: [
      {
        h: 'You have more options than you think',
        p: [
          'Millions of UK households have no off-street parking. Living without a driveway does not rule out an EV; it just changes where you charge.',
        ],
      },
      {
        h: 'The main options',
        p: [
          '- **Book a neighbour’s charger:** with EVShare you can book a home charger nearby, once or on a regular weekly slot, and pay through the app.',
          '- **Lamp-post and on-street chargers:** more councils are installing them. Search your street on the map.',
          '- **Destination charging:** supermarkets, gyms and car parks let you charge while you do something else.',
          '- **Workplace charging:** ask your employer, as many offer it free or cheaply.',
          '- **Rapid hubs:** a weekly 30-minute session can cover a typical week of driving.',
        ],
      },
      {
        h: 'Trailing cables across the pavement',
        p: [
          'Running a cable across the pavement from your house can create a trip hazard and may need council permission. Some councils approve cable channels or gullies; check with yours first.',
        ],
      },
    ],
  },
  {
    slug: 'home-vs-public-charging',
    title: 'Home charger or public charging: which suits you?',
    summary: 'Cost, convenience and when a home charger is worth it.',
    sections: [
      {
        h: 'Home charging',
        p: [
          'If you have off-street parking, a home charger is usually the cheapest and easiest option, especially on an overnight EV tariff. Installation needs a qualified electrician, and you need a suitable spot to park and mount the unit.',
        ],
      },
      {
        h: 'Public charging',
        p: [
          'Public charging works well if you drive long distances, have no driveway or charge only occasionally. It costs more per mile, but there is no installation cost and rapid chargers are quick.',
        ],
      },
      {
        h: 'The middle option: sharing',
        p: [
          'EVShare sits between the two. Drivers without a driveway get home-charger convenience at a neighbour’s price, and hosts earn from a charger that sits idle most of the day.',
        ],
      },
    ],
  },
  {
    slug: 'ev-charging-etiquette',
    title: 'EV charging etiquette',
    summary: 'The unwritten rules that keep public and shared charging working for everyone.',
    sections: [
      {
        h: 'At public chargers',
        p: [
          '- Move your car when charging finishes, as overstay fees are common.',
          '- On a rapid charger, stop at about 80% when others are waiting.',
          '- Do not unplug other cars, even if they look finished.',
          '- Report broken chargers to the operator so they get fixed.',
        ],
      },
      {
        h: 'At a neighbour’s charger',
        p: [
          '- Arrive and leave on time; the host may need their drive.',
          '- Park only where the host’s instructions say, and keep noise down at night.',
          '- Coil the cable neatly and leave the charger as you found it.',
          '- Leave an honest review. It helps other drivers and good hosts.',
        ],
      },
    ],
  },
  {
    slug: 'sharing-your-home-charger',
    title: 'Sharing your home charger: what to know',
    summary: 'How hosts earn, what to check first and how to price your charger.',
    sections: [
      {
        h: 'How it works',
        p: [
          'You list your charger, set your price and the hours it is free, and choose whether to approve each request or allow Instant Book. Drivers pay through EVShare, and your earnings arrive in your wallet 24 hours after each session.',
        ],
      },
      {
        h: 'Before you list',
        p: [
          '- Check your home insurance covers visitors using your charger and parking.',
          '- If you rent or have a leasehold, check that your agreement allows it.',
          '- Make sure your charger was installed by a qualified electrician.',
        ],
      },
      {
        h: 'Pricing',
        p: [
          'Start from what you pay per kWh and add a margin that covers your time and wear. The calculator on the host page suggests a price. Pricing below local rapid chargers tends to fill bookings quickly.',
        ],
      },
    ],
  },
];

export const guide = (slug: string) => GUIDES.find((g) => g.slug === slug);
