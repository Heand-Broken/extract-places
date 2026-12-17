(function () {
  const q = new URLSearchParams(location.search);
  const theme = q.get('theme') || 'light';
  const lang = q.get('lang') || 'en';
  const view = q.get('view') || 'list';

  chrome.storage.local.set({ settings: {
    theme, showAds: q.get('ads') !== '0', locale: lang, manualEntry: true,
  }});

  const cafe = {
    '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop',
    name: 'Blue Bottle Coffee',
    address: { '@type': 'PostalAddress', streetAddress: '1 Ferry Building', addressLocality: 'San Francisco', addressRegion: 'CA', postalCode: '94111', addressCountry: 'US' },
    telephone: '+1 415 555 0101',
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: 'Monday', opens: '07:00', closes: '17:00' }],
    geo: { '@type': 'GeoCoordinates', latitude: '37.7955', longitude: '-122.3937' },
    priceRange: '$$', aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.5', bestRating: '5', reviewCount: '320' },
    url: 'https://places.example.com/blue-bottle',
  };
  const restaurant = {
    '@context': 'https://schema.org', '@type': 'Restaurant',
    name: 'Noma',
    address: { '@type': 'PostalAddress', streetAddress: 'Refshalevej 96', addressLocality: 'Copenhagen', postalCode: '1432', addressCountry: 'DK' },
    telephone: '+45 32 96 29 71',
    openingHours: 'Tue-Sat 18:00-22:00',
    priceRange: '$$$$', aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.8' },
    url: 'https://places.example.org/noma',
  };
  const bookstore = {
    '@context': 'https://schema.org', '@type': 'Store',
    name: '本地书店',
    address: '上海市静安区南京西路 100 号',
    telephone: '+86 21 5555 0100',
    openingHours: '10:00-22:00',
    url: 'https://places.example.net/local-bookstore',
  };
  const pages = [
    { host: 'places.example.com', title: cafe.name, url: cafe.url, jsonLd: [JSON.stringify(cafe)] },
    { host: 'places.example.org', title: restaurant.name, url: restaurant.url, jsonLd: [JSON.stringify(restaurant)] },
    { host: 'places.example.net', title: bookstore.name, url: bookstore.url, jsonLd: [JSON.stringify(bookstore)] },
    {
      host: 'directory.example.edu', title: 'Central Library', url: 'https://directory.example.edu/library',
      og: {
        'og:title': 'Central Library', 'business:contact_data:street_address': '100 Main Street',
        'business:contact_data:locality': 'Boston', 'business:contact_data:region': 'MA',
        'business:contact_data:postal_code': '02108', 'business:contact_data:country_name': 'US',
        'business:contact_data:phone_number': '+1 617 555 0100',
        'place:location:latitude': '42.3601', 'place:location:longitude': '-71.0589',
        'og:url': 'https://directory.example.edu/library',
      },
    },
  ];
  let idx = 0;
  window.__MOCK_READ__ = () => {
    const p = pages[idx % pages.length];
    idx++;
    return {
      ok: true, jsonLd: p.jsonLd || [], microdataHtml: '', og: p.og || {},
      host: p.host, title: p.title, url: p.url, at: Date.now(),
    };
  };

  const waitFor = (fn, cb, tries = 100) => {
    let n = 0;
    const timer = setInterval(() => {
      const hit = fn();
      if (hit) { clearInterval(timer); cb(hit); }
      else if (++n > tries) { clearInterval(timer); document.body.dataset.ready = 'timeout'; }
    }, 100);
  };

  waitFor(() => document.querySelector('.tab[data-view]'), () => {
    document.documentElement.dataset.theme = theme;
    if (view === 'settings') {
      document.querySelector('.tab[data-view="settings"]').click();
      document.body.dataset.ready = '1';
      return;
    }
    if (view === 'export') {
      const clickAndAdd = () => {
        document.querySelector('#read-btn').click();
        waitFor(() => document.querySelector('[data-act="add"]'), () => document.querySelector('[data-act="add"]').click(), 30);
      };
      clickAndAdd();
      waitFor(() => document.querySelectorAll('.job-row').length >= 1, () => {
        clickAndAdd();
        waitFor(() => document.querySelectorAll('.job-row').length >= 2, () => {
          document.querySelector('[data-act="select-all"]').click();
          waitFor(() => document.querySelector('[data-act="export"]:not([disabled])'), () => {
            document.querySelector('[data-act="export"]').click();
            waitFor(() => document.querySelector('.export-preview'), () => { document.body.dataset.ready = '1'; }, 30);
          }, 30);
        }, 30);
      }, 30);
      return;
    }
    const seedAll = () => {
      document.querySelector('#read-btn').click();
      waitFor(() => document.querySelector('[data-act="add"]'), () => document.querySelector('[data-act="add"]').click(), 30);
    };
    seedAll();
    waitFor(() => document.querySelectorAll('.job-row').length >= 1, () => {
      seedAll();
      waitFor(() => document.querySelectorAll('.job-row').length >= 2, () => {
        seedAll();
        waitFor(() => document.querySelectorAll('.job-row').length >= 3, () => {
          seedAll();
          waitFor(() => document.querySelectorAll('.job-row').length >= 4, () => {
            document.body.dataset.ready = '1';
          }, 30);
        }, 30);
      }, 30);
    }, 30);
  });
})();
