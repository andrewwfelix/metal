const fs = require('fs');
const path = require('path');

// --------------------------------------------------------------
// 1. Read and parse products.csv
// --------------------------------------------------------------
const csvPath = path.join(__dirname, 'products.csv');
const csvContent = fs.readFileSync(csvPath, 'utf8');
const lines = csvContent.trim().split(/\r?\n/);
const headers = lines[0].split(',').map(h => h.trim());

// Find column indices
const pageIdx = headers.findIndex(h => h === 'page');
const searchIdx = headers.findIndex(h => h === 'amazon search');
const imageIdx = headers.findIndex(h => h === 'image name');
const affiliateIdx = headers.findIndex(h => h === 'affiliate link');

if (pageIdx === -1 || searchIdx === -1 || imageIdx === -1 || affiliateIdx === -1) {
    console.error('CSV must have columns: page, amazon search, image name, affiliate link');
    process.exit(1);
}

// Build mapping from product key (e.g., "minelab-equinox-900") to { imageFile, affiliateUrl }
const imageMap = new Map();      // key -> image filename
const affiliateMap = new Map();  // key -> affiliate URL

for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim());
    const page = cols[pageIdx];
    const amazonSearch = cols[searchIdx];
    const imageFile = cols[imageIdx];
    const affiliateUrl = cols[affiliateIdx];

    if (!amazonSearch) continue;

    // Convert "Minelab Equinox 900 metal detector" → "minelab-equinox-900"
    let key = amazonSearch.toLowerCase()
        .replace(/ metal detector$/, '')   // remove trailing " metal detector"
        .replace(/\s+/g, '-');             // replace spaces with hyphens

    // Also remove any extra "best-" or other prefixes? Not needed.
    // For image, the file name is already in the CSV.
    if (imageFile) imageMap.set(key, imageFile);
    if (affiliateUrl) affiliateMap.set(key, affiliateUrl);
}

console.log(`Loaded ${imageMap.size} image mappings and ${affiliateMap.size} affiliate mappings.`);

// --------------------------------------------------------------
// 2. Process all .html files in current directory
// --------------------------------------------------------------
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.html') && f !== 'replace-placeholders.js');

files.forEach(file => {
    console.log(`\nProcessing ${file}...`);
    let content = fs.readFileSync(file, 'utf8');
    let changes = 0;

    // Replace [IMAGE: filename.jpg]
    content = content.replace(/\[IMAGE:\s*([^\]]+\.jpg)\]/gi, (match, imagePlaceholder) => {
        // Extract key by removing .jpg
        const key = imagePlaceholder.replace(/\.jpg$/i, '').toLowerCase();
        const imageFile = imageMap.get(key);
        if (!imageFile) {
            console.warn(`  Warning: No image mapping for key "${key}" (from placeholder "${imagePlaceholder}")`);
            return match; // keep original
        }
        // Generate alt text from key
        const altText = key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) + ' metal detector';
        const imgTag = `<img src="/images/${imageFile}" alt="${altText}">`;
        changes++;
        return imgTag;
    });

    // Replace [AFFILIATE: product-key]
    content = content.replace(/\[AFFILIATE:\s*([^\]]+)\]/gi, (match, affiliateKey) => {
        const key = affiliateKey.toLowerCase().trim();
        const affiliateUrl = affiliateMap.get(key);
        if (!affiliateUrl) {
            console.warn(`  Warning: No affiliate URL for key "${key}"`);
            return match;
        }
        changes++;
        return affiliateUrl;
    });

    if (changes === 0) {
        console.log(`  No changes made.`);
        return;
    }

    // Create backup
    const backupFile = file + '.bak';
    if (!fs.existsSync(backupFile)) {
        fs.copyFileSync(file, backupFile);
        console.log(`  Backup created: ${backupFile}`);
    }

    // Write updated content
    fs.writeFileSync(file, content, 'utf8');
    console.log(`  Updated ${file} (${changes} replacements).`);
});

console.log('\nDone.');