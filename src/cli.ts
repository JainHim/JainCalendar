import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { google } from 'googleapis';
import { SusJainMandirProvider } from './providers/susjainmandir';
import { DigambarReferenceProvider } from './providers/reference';
import { VitragVaniProvider } from './providers/vitragvani';
import { TheJainReligionProvider } from './providers/thejainreligion';
import { ProkeralaRohiniProvider } from './providers/prokerala';
import { CrossValidationEngine } from './validator';
import { enrichJainEvent } from './rules';
import { ICalendarExporter } from './exporters/ics';
import { GoogleCalendarSyncEngine } from './exporters/gcal';
import { RawJainEvent } from './types';

const program = new Command();

program
  .name('jain-cal')
  .description('Open-Source Digambar Jain Calendar Scraper & Google Calendar Sync CLI')
  .version('1.0.0');

program
  .command('sync')
  .description('Scrape, cross-validate, and sync Digambar Jain calendar events to JSON, .ics, or Google Calendar')
  .option('-y, --year <year>', 'Target year to sync', String(new Date().getFullYear()))
  .option('-m, --month <month>', 'Target month (1-12)', undefined)
  .option('-s, --sect <sect>', 'Jain tradition sect', 'Digambar')
  .option('--ics [filepath]', 'Export iCalendar (.ics) file (defaults to jain_calendar_<year>.ics)')
  .option('--no-ics', 'Skip iCalendar (.ics) export')
  .option('--json [filepath]', 'Export JSON cache file (defaults to data/jain_events_<year>.json)')
  .option('--no-json', 'Skip JSON export')
  .action(async (options) => {
    const year = parseInt(options.year, 10);
    const month = options.month ? parseInt(options.month, 10) : undefined;
    const icsOption = options.ics === false ? undefined : typeof options.ics === 'string' ? options.ics : `jain_calendar_${year}.ics`;
    const jsonOption = options.json === false ? undefined : typeof options.json === 'string' ? options.json : `data/jain_events_${year}.json`;

    console.log(`\n===============================================================`);
    console.log(`  jain-cal CLI - Scrape, Validate & Sync (${options.sect} Tradition)`);
    console.log(`  Target Year: ${year}${month ? `, Month: ${month}` : ' (Full Year)'}`);
    console.log(`===============================================================\n`);

    const susProvider = new SusJainMandirProvider();
    const tjrProvider = new TheJainReligionProvider();
    const vitragProvider = new VitragVaniProvider();
    const rohiniProvider = new ProkeralaRohiniProvider();
    const referenceProvider = new DigambarReferenceProvider();
    const validator = new CrossValidationEngine();
    const exporter = new ICalendarExporter();

    const filterMonth = (items: RawJainEvent[]): RawJainEvent[] =>
      month ? items.filter(e => e.month === month) : items;

    console.log(`[1/5] Scraping ${susProvider.name}...`);
    const susEvents = filterMonth(await susProvider.fetchYear(year));
    console.log(`      Fetched ${susEvents.length} events from ${susProvider.name}.`);

    console.log(`[2/5] Scraping ${tjrProvider.name}...`);
    const tjrEvents = filterMonth(await tjrProvider.fetchYear(year));
    console.log(`      Fetched ${tjrEvents.length} events from ${tjrProvider.name}.`);

    console.log(`[3/5] Scraping ${vitragProvider.name}...`);
    const vitragEvents = filterMonth(await vitragProvider.fetchYear(year));
    console.log(`      Fetched ${vitragEvents.length} events from ${vitragProvider.name}.`);

    console.log(`[4/5] Scraping ${rohiniProvider.name}...`);
    const rohiniEvents = filterMonth(await rohiniProvider.fetchYear(year));
    console.log(`      Fetched ${rohiniEvents.length} events from ${rohiniProvider.name}.`);

    console.log(`[5/5] Loading Reference Dataset (${referenceProvider.name}) & Cross-Validating...`);
    const referenceEvents = filterMonth(await referenceProvider.fetchYear(year));

    const livePool = [...susEvents, ...tjrEvents, ...vitragEvents, ...rohiniEvents];
    const primaryForValidation = referenceEvents.length > 0 ? referenceEvents : tjrEvents;
    const secondaryForValidation =
      referenceEvents.length > 0 ? livePool : [...susEvents, ...vitragEvents, ...rohiniEvents];

    const validatedEvents = validator.validateEvents(primaryForValidation, secondaryForValidation);

    const zeroErrorEvents = validatedEvents.filter(e => e.validationStatus === 'VALIDATED_ZERO_ERROR');
    const discrepancies = validatedEvents.filter(e => e.validationStatus === 'DISCREPANCY');
    const unvalidated = validatedEvents.filter(e => e.validationStatus === 'UNVALIDATED_SINGLE_SOURCE');

    console.log(`\n  ✅ Verified ${zeroErrorEvents.length} / ${validatedEvents.length} events with 100% Date Agreement.`);
    if (discrepancies.length > 0) {
      console.log(`  ⚠️  Discrepancies (${discrepancies.length}):`);
      for (const d of discrepancies) {
        console.log(`     - ${d.dateString} ${d.title} (${d.tag}): ${d.mismatchDetails}`);
      }
    }
    if (unvalidated.length > 0) {
      console.log(`  ℹ️  Single-source events excluded (${unvalidated.length}):`);
      for (const u of unvalidated) {
        console.log(`     - ${u.dateString} ${u.title} (${u.tag}) [${u.sources.join(', ')}]`);
      }
    }

    const enrichedEvents = zeroErrorEvents.flatMap(enrichJainEvent);

    if (jsonOption) {
      const jsonPath = path.resolve(process.cwd(), jsonOption);
      const jsonDir = path.dirname(jsonPath);
      if (!fs.existsSync(jsonDir)) {
        fs.mkdirSync(jsonDir, { recursive: true });
      }
      fs.writeFileSync(jsonPath, JSON.stringify(enrichedEvents, null, 2), 'utf8');
      console.log(`\n💾 Saved validated dataset to JSON file cache:`);
      console.log(`   👉 ${jsonPath}`);
    }

    if (icsOption) {
      const icsPath = path.resolve(process.cwd(), icsOption);
      const icsData = exporter.generateICS(enrichedEvents, year);
      fs.writeFileSync(icsPath, icsData, 'utf8');
      console.log(`\n🎉 Successfully exported ${enrichedEvents.length} Digambar calendar entries to .ics file:`);
      console.log(`   👉 ${icsPath}\n`);
    }
  });

program
  .command('clean')
  .description('Remove all generated calendar files and local cache data')
  .option('-y, --year <year>', 'Target year', String(new Date().getFullYear()))
  .action((options) => {
    const jsonPath = path.resolve(process.cwd(), `data/jain_events_${options.year}.json`);
    const icsPath = path.resolve(process.cwd(), `jain_calendar_${options.year}.ics`);

    console.log(`\n🧹 Cleaning generated Digambar Jain calendar files for ${options.year}...`);

    if (fs.existsSync(jsonPath)) {
      fs.unlinkSync(jsonPath);
      console.log(`   ✓ Deleted ${jsonPath}`);
    }
    if (fs.existsSync(icsPath)) {
      fs.unlinkSync(icsPath);
      console.log(`   ✓ Deleted ${icsPath}`);
    }

    console.log(`\n✨ Clean complete! All generated local calendar files removed.\n`);
  });

program
  .command('clean-gcal')
  .description('Bulk delete all imported Digambar Jain events from Google Calendar via API')
  .option('-q, --query <query>', 'Search query for events to delete', 'Digambar Jain')
  .option('-c, --calendar <calendar>', 'Calendar ID', 'primary')
  .option('-t, --token <token>', 'Google OAuth Access Token', undefined)
  .action(async (options) => {
    console.log(`\n===============================================================`);
    console.log(`  jain-cal CLI - Bulk Google Calendar Cleaner`);
    console.log(`  Query: "${options.query}", Target Calendar: ${options.calendar}`);
    console.log(`===============================================================\n`);

    if (!options.token) {
      const credsPath = path.resolve(process.cwd(), 'credentials.json');
      if (!fs.existsSync(credsPath)) {
        console.log(`⚠️ Google OAuth Token or credentials.json not found.`);
        console.log(`   Please pass your Google Access Token using --token <access_token>`);
        console.log(`   Or place credentials.json in the project root.\n`);
        return;
      }
    }

    const auth = new google.auth.OAuth2();
    if (options.token) {
      auth.setCredentials({ access_token: options.token });
    }

    const gcalSync = new GoogleCalendarSyncEngine(auth);
    await gcalSync.cleanEvents(options.calendar, options.query);
  });

program.parse(process.argv);
