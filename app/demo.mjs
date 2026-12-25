// Makes the online demo from dashboard.html: sample data only, no login. node demo.mjs <target file>
import fs from 'node:fs';
import path from 'node:path';
const page = fs.readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8'), target = process.argv[2];
const head = `<head><script>window.DEMO=true</script><meta name="description" content="Try Insights for PRTG in your browser. All data is simulated." /><meta property="og:title" content="Insights for PRTG, live demo" /><meta property="og:description" content="What downtime costs, what causes it, and which alarm emails you could avoid. All data is simulated." />`;
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, page.replace('<head>', () => head).replace('<title>Insights for PRTG</title>', '<title>Insights for PRTG, live demo</title>'));
