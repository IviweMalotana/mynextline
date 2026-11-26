import { chromium } from 'playwright'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

const LAWMATICS_URL = 'https://app.lawmatics.com'
const LOGIN_URL = `${LAWMATICS_URL}/login`

const PREFILL_CONSTANTS = {
  'Did this lead require lawyer assessment?': 'Yes',
  'Type of document sent?': 'Laurel Retainer Agreement v13',
  'Intake Specialist (Completed By:)': 'Ivi Malotana',
  'Was the call live answered?': 'Yes',
}

// Field mapping: our intake field keys → Lawmatics form label text + type
const FIELD_TO_LABEL = {
  firstName: { label: 'First name', type: 'text' },
  middleName: { label: 'Middle name', type: 'text' },
  lastName: { label: 'Last name', type: 'text' },
  phone: { label: 'Cell Phone:', type: 'text' },
  email: { label: 'Email (Primary)', type: 'text' },
  dateOfBirth: { label: 'Birthdate', type: 'date' },
  gender: { label: 'Gender', type: 'select' },
  referralSource: { label: 'Referred By:', type: 'select' },
  postalAddress: { label: 'Home Address', type: 'text' },
  zipCode: { label: 'Home Zip Code', type: 'text' },
  employerName: { label: 'Company Legal Name (as shown in paystub):', type: 'text' },
  jobTitle: { label: 'Position/Title at Company:', type: 'text' },
  unionMember: { label: 'Are you a member of a Union?', type: 'select' },
  paystubAddress: { label: 'Address Paystub', type: 'text' },
  workLocation: { label: 'Location worked at', type: 'text' },
  numberOfLocations: { label: 'Number of Locations', type: 'text' },
  employeeCount: { label: 'Number of Employees:', type: 'text' },
  hasAttorney: { label: 'Have you ever been represented by another attorney in this matter?', type: 'select' },
  employerSuedBefore: { label: 'Has your employer been sued for this by other employees before?', type: 'select' },
  priorLawsuits: { label: 'Have you ever been involved in a lawsuit with ANY employer before this?', type: 'select' },
  remoteWorker: { label: 'Are you a Remote worker?', type: 'select' },
  stillEmployed: { label: 'Still Employed:', type: 'select' },
  employmentStartDate: { label: 'Start Date:', type: 'date' },
  lastDayWorked: { label: 'End Date:', type: 'date' },
  signedSeverance: { label: 'Did you Sign a Severance Agreement?', type: 'select' },
  hourlyOrSalary: { label: 'Hourly or Salary?', type: 'select' },
  employmentType: { label: 'Contractor (1099) or Employee (W-2)?', type: 'select' },
  managesEmployees: { label: 'Did you manage other employees?', type: 'select' },
  howManyManaged: { label: 'How many employees', type: 'text' },
  salaryRate: { label: 'How much does your employer pay you per hour?', type: 'text' },
  hrSupervisorEmail: { label: 'HR/Supervisor Email', type: 'text' },
  worksMore8hrs: { label: 'Do you work more than 8 hours a day?', type: 'select' },
  hoursExplanation: { label: 'Please explain if more or less than 8 hours a day?', type: 'text' },
  daysPerWeek: { label: 'How many days a week worked', type: 'text' },
  worksMore40hrs: { label: 'Do you work more than 40 hours per week?', type: 'select' },
  clockSystem: { label: 'How are your hours tracked? Is there a clock in/clock out system?', type: 'select' },
  clockType: { label: 'How did you clock in', type: 'select' },
  restBreak: { label: 'Are you always given a 10 minute uninterrupted rest break every 4 hours?', type: 'select' },
  restBreakNote: { label: 'Additional Note:', type: 'text' },
  mealBreak: { label: 'Are you always given a 30-minute uninterrupted meal break after working for 5 hours?', type: 'select' },
  mealBreakNote: { label: 'Additional Information', type: 'text' },
  businessExpenses: { label: 'Have you incurred business expenses that you were not reimbursed for? For example, for business travel, mileage, cellphone, and equipment?', type: 'select' },
  payStubs: { label: 'Pay stubs', type: 'select' },
  payStubDetail: { label: 'Do you receive a pay stub with hours worked, pay rate, and total pay?', type: 'select' },
  discriminated: { label: 'Have you ever been discriminated against at work?', type: 'select' },
  harassed: { label: 'Have you ever been harassed at work?', type: 'select' },
  retaliated: { label: 'Have you been retaliated against for exercising your rights at work? For example, for making complaints or refusing to do something you felt was wrong?', type: 'select' },
  disabilityAccommodation: { label: 'Did you have any disabilities that your employer refused to accommodate?', type: 'select' },
  discriminationBasis: { label: 'On what basis were you discriminated against?', type: 'select' },
  discriminationDate: { label: 'When were you last discriminated against?', type: 'date' },
  discriminationHarm: { label: 'Can you describe the harm this discrimination has caused you?', type: 'text' },
  physicalSymptoms: { label: 'Have you experienced any physical symptoms as a result of all these things you have undergone at work?', type: 'select' },
  emotionalDistress: { label: 'Have you suffered any emotional distress from your situation at work and how you were treated there?', type: 'select' },
  medicalVisits: { label: 'Have You Visited Any Medical Office Because Of What Happened To You? (Therapist, Healthcare Provider, Doctor, etc.)?', type: 'select' },
  medicalType: { label: 'If Yes, What Type of Medical Attention Did You Get?', type: 'select' },
  hasMedicalRecords: { label: 'Do You Have Any Medical Records/Proof of Visitation to These Places That You Can Provide?', type: 'select' },
  hasDocumentation: { label: 'Overall, What Kind of Documentation (Evidence) Do You Have in Your Possession for This Case?', type: 'select' },
  filedComplaintAtWork: { label: 'Did you ever file a complaint at work about what was happening to you?', type: 'select' },
  signedWhenLetGo: { label: 'Did you sign anything at the time that you were let go?', type: 'text' },
  laborCommissioner: { label: 'Have you filed anything with the labor commissioner or anywhere else about this matter?', type: 'text' },
  companyDefense: { label: 'What is the company going to say that you did wrong?', type: 'text' },
  witnesses: { label: 'Is there someone we can contact who knows details about your case?', type: 'text' },
  othersAffected: { label: 'Has anyone at your company gone through something similar as you?', type: 'select' },
  anythingElse: { label: 'Anything else you want to tell me about your case?', type: 'text' },
  causesOfAction: { label: 'Causes of Action:', type: 'select' },
  leadSource: { label: 'How did the lead come to us?', type: 'select' },
  liveAnswered: { label: 'Was the call live answered?', type: 'select' },
  lawyerAssessment: { label: 'Did this lead require lawyer assessment?', type: 'select' },
  documentSent: { label: 'Type of document sent?', type: 'select' },
  signedOnCall: { label: 'Did the lead sign the document on the Call?', type: 'select' },
  intakeSpecialist: { label: 'Intake Specialist (Completed By:)', type: 'select' },
  tags: { label: 'Tags for completion/non-completion', type: 'select' },
  estimatedValue: { label: 'Estimated Value', type: 'text' },
  additionalNotes: { label: 'Additional notes from the intaker:', type: 'text' },
}

// Conditional reveal map verified in the live intake form. A parent select
// reveals children only after its value is set and React re-renders, so child
// fields must be filled in a later pass, scoped to their parent (many are all
// labelled "Additional Information").
const REVEAL_RULES = [
  { parent: 'employer been sued for this', byValue: { Yes: ['Additional Information'] } },
  { parent: 'involved in a lawsuit with ANY employer', byValue: { Yes: ['Additional Information'] } },
  { parent: 'Still Employed', children: ['Start Date', 'End Date', 'Sign a Severance Agreement'] },
  { parent: 'Sign a Severance Agreement', byValue: { Yes: ['Additional Information'] } },
  {
    parent: 'Hourly or Salary',
    byValue: {
      Hourly: ['How much does your employer pay you per hour'],
      Salary: ['What is your annual salary'],
    },
  },
  { parent: 'Contractor (1099) or Employee', children: ['How many employees', 'HR/Supervisor Email'] },
  { parent: 'manage other employees', byValue: { Yes: ['How many employees', 'HR/Supervisor Email'] } },
  { parent: 'more than 8 hours a day', byValue: { Yes: ['Please explain if more or less than 8 hours a day'] } },
  { parent: 'more than 40 hours per week', byValue: { Yes: ['Any additional notes'] } },
  { parent: 'hours tracked', children: ['How did you clock in'] },
  { parent: '10 minute uninterrupted rest break', byValue: { No: ['Additional Note'] } },
  { parent: '30-minute uninterrupted meal break', byValue: { No: ['Additional Information'] } },
  { parent: 'business expenses', byValue: { Yes: ['Additional Information'] } },
  { parent: 'receive a pay stub', byValue: { Yes: ['Additional Note'] } },
  {
    parent: 'discriminated against at work',
    byValue: {
      Yes: [
        'On what basis were you discriminated',
        'If selected Other, please specify',
        'When were you last discriminated',
        'Can you describe the harm this discrimination',
        'Additional Information',
      ],
    },
  },
  {
    parent: 'harassed at work',
    byValue: {
      Yes: [
        'When did this last occur',
        'Who harassed you',
        'Can you tell me what happened',
        'How many times did this happen',
      ],
    },
  },
  { parent: 'retaliated against for exercising', byValue: { Yes: ['Can you explain what happened'] } },
  { parent: 'disabilities that your employer refused', byValue: { Yes: ['Additional Information', '(date)'] } },
  { parent: 'physical symptoms', byValue: { Yes: ['Additional Information'] } },
  { parent: 'emotional distress', byValue: { Yes: ['Additional Information'] } },
  {
    parent: 'Visited Any Medical Office',
    byValue: { Yes: ['What Type of Medical Attention', 'Medical Records/Proof'] },
  },
  {
    parent: 'file a complaint at work',
    byValue: {
      Yes: [
        'Who did you log your complaint with',
        'verbally or in writing',
        'After you logged your complaint',
      ],
    },
  },
  { parent: 'After you logged your complaint', byValue: { Yes: ['Additional Information'] } },
  { parent: 'sign anything at the time that you were let go', byValue: { Yes: ['Additional Information'] } },
  {
    parent: 'anyone at your company gone through something similar',
    byValue: { Yes: ['Additional Information', 'Can you introduce us'] },
  },
]

export { FIELD_TO_LABEL, PREFILL_CONSTANTS, REVEAL_RULES }

// Fixed values the firm wants on every intake form, independent of the call
// notes. `force` overrides anything extracted; otherwise it only fills a gap.
const FORM_DEFAULTS = {
  documentSent: { value: '45%', force: true },
  intakeSpecialist: { value: 'Nicole', force: true },
  tags: { value: 'Intake Form Complete', force: false },
}

export class LawmaticsAutomation {
  constructor() {
    this.browser = null
    this.context = null
    this.page = null
    this.matterTab = null
    this.formPage = null
    this.matterId = null
    this.loggedIn = false
    this.contactCreated = false
    this.matterOpen = false
    this.formOpen = false
    this.syncedFields = new Set()
    this._onStatus = null
    this._counterPath = join(__dirname, '.test-counter')
  }

  set onStatus(fn) { this._onStatus = fn }

  _emit(status, message, extra) {
    if (this._onStatus) this._onStatus({ status, message, ...extra })
  }

  _readCounter() {
    try {
      if (existsSync(this._counterPath))
        return parseInt(readFileSync(this._counterPath, 'utf-8').trim(), 10) || 0
    } catch { /* ignore */ }
    return 0
  }

  _incrementCounter() {
    const next = this._readCounter() + 1
    writeFileSync(this._counterPath, String(next), 'utf-8')
    return next
  }

  async launch(headless = false) {
    // A persistent profile keeps the Google session (cookies, device trust)
    // between runs. First run: let the operator sign in with Google in the
    // window; later runs reuse the session. System Chrome is preferred because
    // Google blocks sign-in more often in Playwright's bundled Chromium.
    const profileDir = process.env.LAWMATICS_PROFILE_DIR || join(__dirname, '.browser-profile')
    const options = {
      headless,
      viewport: { width: 1440, height: 900 },
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-first-run',
        '--no-default-browser-check',
      ],
      ignoreDefaultArgs: ['--enable-automation'],
    }

    const channelEnv = process.env.LAWMATICS_BROWSER_CHANNEL
    const channel = channelEnv === 'bundled' ? null : (channelEnv || 'chrome')
    try {
      this.context = await chromium.launchPersistentContext(profileDir, {
        ...options,
        ...(channel ? { channel } : {}),
      })
    } catch (err) {
      if (!channel) {
        this._emit('launched', 'System Chrome not available, using bundled Chromium')
        this.context = await chromium.launchPersistentContext(profileDir, options)
      } else {
        throw err
      }
    }
    this.browser = this.context
    this.page = this.context.pages()[0] || await this.context.newPage()
    this.matterTab = this.page
    // If the operator closes the window, drop the stale handles so the next
    // action relaunches instead of failing on a closed context.
    this.context.on('close', () => {
      this.browser = null
      this.context = null
      this.page = null
      this.matterTab = null
      this.formPage = null
      this.loggedIn = false
    })
    this._emit('launched', 'Browser launched')
  }

  // The matter/contact tab. The intake form opens in its own tab, so form
  // actions and matter actions must not share one page handle.
  mainPage() {
    return this.matterTab && !this.matterTab.isClosed() ? this.matterTab : this.page
  }

  useFormTab() {
    if (this.formPage && !this.formPage.isClosed()) this.page = this.formPage
    return this.page
  }

  isBrowserAlive() {
    try {
      if (!this.browser || !this.context) return false
      const pages = this.context.pages()
      if (!pages.length) return false
      if (!this.page || this.page.isClosed()) this.page = pages[0]
      return true
    } catch {
      return false
    }
  }

  async _isSignedIn() {
    try {
      const url = this.page.url()
      if (!url.startsWith(LAWMATICS_URL)) return false
      if (/\/(login|signin|sign-in|auth)(\/|$|\?)/.test(url)) return false

      const passwordField = await this.page
        .locator('input[type="password"], input[name="password"]')
        .first()
        .isVisible({ timeout: 500 })
        .catch(() => false)
      if (passwordField) return false

      // A login screen without a password field still offers a sign-in action.
      const signInButton = await this.page
        .getByRole('button', { name: /sign in|log ?in/i })
        .first()
        .isVisible({ timeout: 500 })
        .catch(() => false)
      if (signInButton) return false

      return true
    } catch {
      return false
    }
  }

  // ── Login ──────────────────────────────────────────────────────────

  async login(email, password) {
    if (!this.page) throw new Error('Browser not launched')
    const googleSso = process.env.LAWMATICS_GOOGLE_SSO === 'true' || !password

    if (googleSso) {
      this._emit('logging_in', 'Opening Lawmatics for Google sign-in...')
      await this.page.goto(LAWMATICS_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => {})
      // The app boots before it decides to redirect, so give it a moment and
      // treat a visible login field as "not signed in" even at the root URL.
      await this.page.waitForTimeout(3000)
      const signedIn = await this._isSignedIn()

      if (signedIn) {
        this.loggedIn = true
        this._emit('logged_in', 'Lawmatics session restored')
        return
      }

      this._emit('awaiting_google', 'Sign in with Google in the companion window, including the one-time verification code...')
      const deadline = Date.now() + 10 * 60 * 1000
      while (Date.now() < deadline) {
        await this.page.waitForTimeout(2000)
        if (await this._isSignedIn()) {
          this.loggedIn = true
          this._emit('logged_in', 'Signed into Lawmatics with Google')
          return
        }
      }
      throw new Error('Google sign-in timed out after 10 minutes')
    }

    this._emit('logging_in', 'Logging into Lawmatics...')

    await this.page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 })

    const emailInput = this.page.locator('input[type="email"], input[name="email"]').first()
    await emailInput.waitFor({ timeout: 10_000 })
    await emailInput.fill(email)

    const passInput = this.page.locator('input[type="password"], input[name="password"]').first()
    await passInput.waitFor({ timeout: 5000 })
    await passInput.fill(password)

    const submit = this.page.locator('button[type="submit"], input[type="submit"]').first()
    await submit.click()

    await this.page.waitForURL(url => !url.href.includes('/login'), { timeout: 20_000 })
    await this.page.waitForLoadState('domcontentloaded').catch(() => {})

    this.loggedIn = true
    this._emit('logged_in', 'Logged into Lawmatics')
  }

  async openSignInPage() {
    if (!this.page) throw new Error('Browser not launched')
    await this.page.goto(LAWMATICS_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => {})
    this._emit('signin_window_open', 'Sign-in window open — sign in to Lawmatics, Eve and Scorpion in this window')
  }

  async draftEmail({ to, cc, subject, body, send = false }) {
    if (!this.page) throw new Error('Browser not launched')
    this._emit(send ? 'sending_email' : 'drafting_email', send ? 'Opening Gmail to send the email...' : 'Opening Gmail to draft the email...')

    await this.page
      .goto('https://mail.google.com/mail/u/0/#inbox', { waitUntil: 'domcontentloaded', timeout: 30_000 })
      .catch(() => {})
    await this.page.waitForTimeout(3500)

    if (this.page.url().includes('accounts.google.com')) {
      throw new Error('Gmail is not signed in in the companion window. Sign in once, then try again.')
    }

    const compose = this.page.getByRole('button', { name: /^compose$/i }).first()
    await compose.waitFor({ timeout: 15_000 })
    await compose.click()
    await this.page.waitForTimeout(1500)

    const toField = this.page
      .locator(
        'input[aria-label*="To recipients" i], textarea[aria-label*="To recipients" i], input[name="to"], textarea[name="to"]',
      )
      .first()
    await toField.fill(String(to || ''))
    await this.page.keyboard.press('Enter')

    if (cc) {
      const ccButton = this.page.getByText(/^Cc$/).first()
      if (await ccButton.isVisible().catch(() => false)) {
        await ccButton.click()
        await this.page.waitForTimeout(500)
        const ccField = this.page
          .locator('input[aria-label*="Cc recipients" i], textarea[aria-label*="Cc recipients" i], input[name="cc"]')
          .first()
        if (await ccField.isVisible().catch(() => false)) {
          await ccField.fill(String(cc))
          await this.page.keyboard.press('Enter')
        }
      }
    }

    const subjectField = this.page
      .locator('input[name="subjectbox"], input[aria-label*="Subject" i]')
      .first()
    await subjectField.fill(String(subject || ''))

    const bodyField = this.page
      .locator('div[aria-label="Message Body"], div[role="textbox"][contenteditable="true"]')
      .first()
    await bodyField.click()
    await bodyField.fill(String(body || ''))
    await this.page.waitForTimeout(500)

    // Gmail autosaves, but Ctrl+S forces the draft to be written now.
    await this.page.keyboard.press('Control+s').catch(() => {})
    await this.page.waitForTimeout(800)

    if (send) {
      const sendButton = this.page
        .getByRole('button', { name: /^send$/i })
        .first()
      await sendButton.click({ timeout: 10_000 })
      await this.page.waitForTimeout(2500)
      const sent = await this.page
        .getByText(/message sent|your message has been sent/i)
        .first()
        .isVisible({ timeout: 8000 })
        .catch(() => false)
      if (!sent) {
        // Compose closes on a successful send even when the toast is missed.
        const composeOpen = await this.page
          .locator('input[name="subjectbox"]')
          .first()
          .isVisible()
          .catch(() => false)
        if (composeOpen) throw new Error('Gmail did not confirm the send. Check the draft.')
      }
      this._emit('email_sent', 'Email sent from Gmail')
      return { sent: true, subject, to }
    }

    this._emit('email_drafted', 'Email drafted in Gmail')
    return { drafted: true, subject, to }
  }

  async lookupCompany(name) {
    if (!this.page) throw new Error('Browser not launched')
    const company = String(name || '').trim()
    if (!company) throw new Error('No company name to look up')

    this._emit('company_lookup', `Looking up ${company}...`)
    const query = `${company} headquarters address number of employees industry`
    const search = await this.context.newPage()
    const pages = []
    let snippets = []

    try {
      await search.goto(`https://www.bing.com/search?q=${encodeURIComponent(query)}`, {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      })
      await search.waitForTimeout(2500)
      snippets = await search.locator('li.b_algo').allInnerTexts().catch(() => [])
      const links = await search
        .locator('li.b_algo h2 a')
        .evaluateAll((anchors) => anchors.slice(0, 4).map((a) => a.href))
        .catch(() => [])

      for (const url of links) {
        if (!/^https?:/i.test(url)) continue
        const page = await this.context.newPage()
        try {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 })
          await page.waitForTimeout(1200)
          const text = await page.locator('body').innerText().catch(() => '')
          if (text.trim()) pages.push({ url, text: text.slice(0, 6000) })
        } catch {
          // A blocked or slow result should not stop the lookup.
        } finally {
          await page.close().catch(() => {})
        }
      }
    } finally {
      await search.close().catch(() => {})
    }

    this._emit('company_lookup_done', `Found ${pages.length} pages for ${company}`)
    return {
      name: company,
      snippets: snippets.slice(0, 8),
      pages,
    }
  }

  // ── Search targeting ───────────────────────────────────────────────

  // A phone typed into Lawmatics can appear with spaces, dashes or brackets, so
  // match the digits with optional separators rather than the literal string.
  _phonePattern(phone) {
    const digits = String(phone || '').replace(/\D/g, '')
    const last10 = digits.slice(-10)
    if (last10.length < 7) return null
    return new RegExp(last10.split('').join('\\D{0,3}'))
  }

  async _searchInputCandidates() {
    const locator = this.page.locator(
      'input[type="search"], input[placeholder*="search" i], input[name*="search" i], input[aria-label*="search" i]',
    )
    const total = await locator.count()
    const out = []
    for (let i = 0; i < total; i++) {
      const el = locator.nth(i)
      if (!(await el.isVisible().catch(() => false))) continue
      const box = await el.boundingBox().catch(() => null)
      if (!box || box.width < 40) continue
      const flags = await el.evaluate((node) => {
        const sidebar =
          'aside, [class*="sidebar" i], [class*="side-nav" i], [class*="sidenav" i], [class*="left-nav" i], [class*="leftnav" i], [data-testid*="sidebar" i]'
        const header =
          'header, [role="banner"], [class*="topbar" i], [class*="top-bar" i], [class*="navbar" i], [class*="app-header" i], [class*="global-search" i]'
        return {
          inSidebar: !!node.closest(sidebar),
          inHeader: !!node.closest(header),
        }
      }).catch(() => ({ inSidebar: false, inHeader: false }))
      out.push({ el, box, ...flags })
    }
    return out
  }

  // The contacts page has several search boxes. The one in the left nav is not
  // the contact search, so pick by position and container instead of DOM order.
  async _pickSearchInput(prefer = 'top') {
    const override = process.env.LAWMATICS_SEARCH_SELECTOR
    if (override) {
      const el = this.page.locator(override).first()
      if (await el.isVisible().catch(() => false)) return el
    }

    const candidates = (await this._searchInputCandidates()).filter((c) => !c.inSidebar)
    if (!candidates.length) return null

    const scored = candidates.map((c) => {
      let score = 0
      if (c.inHeader) score += prefer === 'top' ? 1000 : -200
      if (prefer === 'top') score -= c.box.y
      else score += c.box.y / 2 - (c.inHeader ? 0 : 100)
      return { ...c, score }
    })
    scored.sort((a, b) => b.score - a.score)
    return scored[0].el
  }

  async _fillSearch(input, phone) {
    await input.click({ timeout: 5000 })
    await input.fill('')
    await input.fill(phone.trim())
    // Let the debounced suggestion list render.
    await this.page.waitForTimeout(2500)
  }

  async _firstVisibleResult(pattern) {
    const rows = this.page
      .locator('a, tr, li, [role="option"], [role="row"], [role="menuitem"]')
      .filter({ hasText: pattern })
    const count = await rows.count()
    let best = null
    let bestLength = Infinity
    for (let i = 0; i < count; i++) {
      const el = rows.nth(i)
      if (!(await el.isVisible().catch(() => false))) continue
      const text = (await el.innerText().catch(() => '')) || ''
      if (!pattern.test(text)) continue
      if (text.length < bestLength) {
        best = el
        bestLength = text.length
      }
    }
    if (best) return best

    const loose = this.page.getByText(pattern).first()
    return (await loose.isVisible().catch(() => false)) ? loose : null
  }

  // Type the number into the top search bar first, then the contacts list
  // search. Never into the left navigation.
  async _runContactSearch(phone) {
    const pattern = this._phonePattern(phone)
    if (!pattern) throw new Error('Enter a phone number with at least 7 digits')
    this.page = this.mainPage()

    await this.page
      .goto(`${LAWMATICS_URL}/contacts`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      .catch(() => {})
    await this.page.waitForTimeout(1500)
    await this.page
      .locator('input[placeholder*="Search" i], input[type="search"]')
      .first()
      .waitFor({ timeout: 8000 })
      .catch(() => {})

    const top = await this._pickSearchInput('top')
    if (top) {
      await this._fillSearch(top, phone)
      const hit = await this._firstVisibleResult(pattern)
      if (hit) return { found: true, row: hit, pattern, via: 'top search' }

      await this.page.keyboard.press('Enter').catch(() => {})
      await this.page.waitForTimeout(2500)
      const afterEnter = await this._firstVisibleResult(pattern)
      if (afterEnter) return { found: true, row: afterEnter, pattern, via: 'top search' }
    }

    if (!this.page.url().includes('/contacts')) {
      await this.page
        .goto(`${LAWMATICS_URL}/contacts`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
        .catch(() => {})
      await this.page.waitForTimeout(1200)
    }

    const content = await this._pickSearchInput('content')
    if (content) {
      await this._fillSearch(content, phone)
      const hit = await this._firstVisibleResult(pattern)
      if (hit) return { found: true, row: hit, pattern, via: 'contacts list' }
    }

    return { found: false, pattern, via: top ? 'top search' : 'no search box' }
  }

  // The top bar's global search is the entry point the firm uses; its
  // placeholder is stable. Fall back to position when the UI renames it.
  async _globalSearchInput() {
    const exact = this.page.getByPlaceholder('Search Lawmatics...').first()
    if (await exact.isVisible().catch(() => false)) return exact
    const loose = this.page.getByPlaceholder(/search lawmatics/i).first()
    if (await loose.isVisible().catch(() => false)) return loose
    return this._pickSearchInput('top')
  }

  // Find the search result link that points at a numbered contact record.
  async _findContactResultLink(pattern) {
    const patterns = (Array.isArray(pattern) ? pattern : [pattern]).filter(Boolean)
    const matches = (text) => patterns.some((p) => p.test(text))
    const links = this.page.locator('a[href^="/contacts/"]')
    const total = await links.count()
    let fallback = null
    let contactLinks = 0
    for (let i = 0; i < total; i++) {
      const link = links.nth(i)
      if (!(await link.isVisible().catch(() => false))) continue
      const href = (await link.getAttribute('href').catch(() => '')) || ''
      if (!/\/contacts\/\d+/.test(href)) continue
      contactLinks++
      if (!fallback) fallback = link
      const text = (await link.innerText().catch(() => '')) || ''
      if (matches(text)) return link
    }
    return contactLinks === 1 ? fallback : null
  }

  // A name search is "first last", in any case, with any spacing between the
  // parts so "Ana  Galaviz" and "ana galaviz" both match the record text.
  _namePattern(name) {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
    if (parts.length === 0) return null
    const escaped = parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return new RegExp(escaped.join('\\s+'), 'i')
  }

  // Matter Information renders each label with the value in the next cell.
  async _readMatterField(label) {
    try {
      const row = this.page.locator(`:text-is("${label}")`).first()
      if (!(await row.isVisible().catch(() => false))) return null
      const value = await row.locator('xpath=following-sibling::*[1]').innerText().catch(() => '')
      return value.trim() || null
    } catch {
      return null
    }
  }

  // ── Search contact by phone ────────────────────────────────────────

  async searchContact(phone) {
    if (!this.loggedIn) throw new Error('Not logged in')
    this._emit('searching', `Searching contacts for phone: ${phone}`)

    const result = await this._runContactSearch(phone)
    if (result.found) {
      this._emit('contact_found', `Contact found with phone ${phone} (${result.via})`)
      return { found: true, phone }
    }

    this._emit('contact_not_found', `No contact found for ${phone}`)
    return { found: false, phone }
  }

  // ── Check a phone: contact, matter and ownership ──────────────────
  // Follows the firm's own lookup path: global search → contact record →
  // matters tab → matter details → activity log. Returns the ownership fields
  // the admin dialog shows, and never writes anything.
  async checkContact(phone, name = '') {
    if (!this.loggedIn) throw new Error('Not logged in')
    phone = String(phone || '').trim()
    name = String(name || '').trim()
    if (!phone && !name) throw new Error('A phone number or a name is required')
    this.page = this.mainPage()
    this._emit('checking_contact', `Checking Lawmatics for ${phone || name}...`)

    const phonePattern = phone ? this._phonePattern(phone) : null
    const namePattern = name ? this._namePattern(name) : null
    const patterns = [phonePattern, namePattern].filter(Boolean)
    if (patterns.length === 0) {
      throw new Error('Enter at least 7 digits of a phone number, or a full name')
    }
    const searchPattern = phonePattern || namePattern

    const result = {
      phone,
      name,
      matchedOn: null,
      found: false,
      contactName: null,
      contactId: null,
      contactEmail: null,
      hasMatter: false,
      matterCount: 0,
      matterTitles: [],
      matterId: null,
      matterTitle: null,
      stage: null,
      status: null,
      matterOwner: null,
      leadAttorney: null,
      originatingAttorney: null,
      assignedStaff: null,
      createdBy: null,
      via: null,
      debug: null,
      debugDetails: null,
    }

    // 1. The global top-bar search, from the dashboard.
    await this.page
      .goto(`${LAWMATICS_URL}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
      .catch(() => {})
    await this.page.waitForTimeout(1200)

    const searchInput = await this._globalSearchInput()
    let searchMatterId = null
    const readMatterIds = async () => {
      const hrefs = await this.page
        .locator('a[href*="/matters/"]')
        .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href') || ''))
        .catch(() => [])
      return [
        ...new Set(
          hrefs.map((href) => href.match(/\/matters\/(\d+)/)?.[1]).filter((id) => Boolean(id)),
        ),
      ]
    }

    if (searchInput) {
      await this._fillSearch(searchInput, phone || name)
      result.via = 'top search'
      const ids = await readMatterIds()
      if (ids.length > 0) searchMatterId = ids[0]
    } else {
      // Older layouts: contacts list search, never the left navigation.
      await this.page
        .goto(`${LAWMATICS_URL}/contacts`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
        .catch(() => {})
      await this.page.waitForTimeout(1200)
      const listSearch = await this._pickSearchInput('content')
      if (listSearch) {
        await this._fillSearch(listSearch, phone || name)
        result.via = 'contacts list'
      }
    }

    let contactLink = await this._findContactResultLink(patterns)
    if (!contactLink && searchInput) {
      await this.page.keyboard.press('Enter').catch(() => {})
      await this.page.waitForTimeout(2500)
      contactLink = await this._findContactResultLink(patterns)
      const ids = await readMatterIds()
      if (!searchMatterId && ids.length > 0) searchMatterId = ids[0]
    }

    // The global search does not always return contact records for a phone
    // number. Fall back to the Contacts list filter and try the number in a
    // few formats before declaring it missing.
    if (!contactLink) {
      result.via = 'contacts list'
      await this.page
        .goto(`${LAWMATICS_URL}/contacts`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
        .catch(() => {})
      await this.page.waitForTimeout(1800)

      const listSearch = await this._pickSearchInput('content')
      const digits = phone.replace(/\D/g, '')
      const queries = [phone.trim(), digits, digits.slice(-10), name.trim()]
        .filter(Boolean)
        .filter((q, i, all) => all.indexOf(q) === i)

      for (const query of queries) {
        if (!query) continue
        if (!listSearch) break
        await this._fillSearch(listSearch, query)
        await this.page.waitForTimeout(2200)
        contactLink = await this._findContactResultLink(patterns)
        if (!contactLink) {
          const hit = await this._firstVisibleResult(searchPattern)
          if (hit) {
            const tag = await hit.evaluate((el) => el.tagName.toLowerCase()).catch(() => '')
            const href = await hit.getAttribute('href').catch(() => '')
            if (tag === 'a' && href && /\/contacts\/\d+/.test(href)) {
              contactLink = hit
            } else {
              const link = hit.locator('a[href^="/contacts/"]').first()
              if (await link.isVisible().catch(() => false)) contactLink = link
            }
          }
        }
        if (contactLink) break
      }
    }

    if (!contactLink) {
      this._emit('contact_checked', `No contact found for ${phone} (searched: ${result.via || 'top search'})`)
      return result
    }

    const href = (await contactLink.getAttribute('href').catch(() => '')) || ''
    result.contactId = href.match(/\/contacts\/(\d+)/)?.[1] || null
    const linkText = (await contactLink.innerText().catch(() => '')).trim()
    const pieces = linkText
      .split(/\n| - /)
      .map((t) => t.trim())
      .filter(Boolean)
    result.contactName =
      pieces.find(
        (t) =>
          !/^contact$/i.test(t) &&
          !t.includes('@') &&
          !patterns.some((p) => p.test(t)),
      ) || null
    result.found = true
    result.matchedOn = namePattern && namePattern.test(linkText)
      ? 'name'
      : phonePattern && phonePattern.test(linkText)
        ? 'phone'
        : 'record'

    if (!result.contactId) {
      this._emit('contact_checked', `Contact found for ${phone}, but its record link had no id`)
      return result
    }

    try {
      // 2. Contact record: email and the canonical name.
      await this.page
        .goto(`${LAWMATICS_URL}/contacts/${result.contactId}/index`, {
          waitUntil: 'domcontentloaded',
          timeout: 20_000,
        })
        .catch(() => {})
      await this.page.waitForTimeout(1200)
      const emailLink = this.page.locator('a[href^="mailto:"]').first()
      if (await emailLink.isVisible().catch(() => false)) {
        const mail = (await emailLink.getAttribute('href').catch(() => '')) || ''
        result.contactEmail = (mail.replace(/^mailto:/i, '').split('?')[0] || '').trim() || null
      }
      if (!result.contactName) {
        const heading = await this.page.locator('h1, h2').first().innerText().catch(() => '')
        result.contactName = heading.trim() || null
      }

      // 3. Matters tab: each matter id sits in its href.
      await this.page
        .goto(`${LAWMATICS_URL}/contacts/${result.contactId}/matters`, {
          waitUntil: 'domcontentloaded',
          timeout: 20_000,
        })
        .catch(() => {})
      await this.page.waitForTimeout(1500)
      // Matter links are not consistently /matters/<id>/index. Read every
      // matter href, keep unique numeric ids, and fall back to the
      // "Go to Matter" control if the list uses buttons instead of anchors.
      const matterHrefs = await this.page
        .locator('a[href*="/matters/"]')
        .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href') || ''))
        .catch(() => [])
      const matterIds = [
        ...new Set(
          matterHrefs
            .map((href) => href.match(/\/matters\/(\d+)/)?.[1])
            .filter((id) => Boolean(id)),
        ),
      ]
      result.matterCount = matterIds.length
      if (matterIds.length > 0) {
        result.hasMatter = true
        result.matterId = matterIds[0]
        const titles = await this.page
          .locator(`a[href*="/matters/${matterIds[0]}"]`)
          .allInnerTexts()
          .catch(() => [])
        result.matterTitles = titles
          .map((t) => t.trim())
          .filter((t) => t && !/^go to matter$/i.test(t))
          .slice(0, 6)
      } else if (searchMatterId) {
        // The search results already showed the matter; trust that id instead
        // of depending on the matters tab markup.
        result.hasMatter = true
        result.matterCount = 1
        result.matterId = searchMatterId
      } else {
        // Second pass: the contact page itself often carries the matter card
        // and a Go to Matter control, even when the matters tab is empty.
        await this.page
          .goto(`${LAWMATICS_URL}/contacts/${result.contactId}/index`, {
            waitUntil: 'domcontentloaded',
            timeout: 20_000,
          })
          .catch(() => {})
        await this.page.waitForTimeout(1500)

        const moreHrefs = await this.page
          .locator('a[href*="/matters/"]')
          .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href') || ''))
          .catch(() => [])
        const moreIds = [
          ...new Set(
            moreHrefs
              .map((href) => href.match(/\/matters\/(\d+)/)?.[1])
              .filter((id) => Boolean(id)),
          ),
        ]

        if (moreIds.length > 0) {
          result.hasMatter = true
          result.matterCount = moreIds.length
          result.matterId = moreIds[0]
        } else {
          const goToMatter = this.page.getByText(/go to matter/i).first()
          if (await goToMatter.isVisible({ timeout: 3000 }).catch(() => false)) {
            const [popup] = await Promise.all([
              this.context.waitForEvent('page', { timeout: 3000 }).catch(() => null),
              goToMatter.click({ timeout: 5000 }).catch(() => {}),
            ])
            const openedUrl = popup ? popup.url() : this.page.url()
            const openedId = openedUrl.match(/\/matters\/(\d+)/)?.[1] || null
            if (openedId) {
              result.hasMatter = true
              result.matterCount = 1
              result.matterId = openedId
            }
            await popup?.close().catch(() => {})
          }
        }
      }

      // Diagnostic so a failed detection can be reported without guessing.
      result.debug = `url=${this.page.url()} ` +
        `matterLinks=${matterHrefs.length} ` +
        `matterIds=${matterIds.join(',') || 'none'} ` +
        `text=${(await this.page.locator('body').innerText().catch(() => ''))
          .replace(/\s+/g, ' ')
          .slice(0, 300)}`
    } catch {
      // Keep the contact result even if a matter page fails.
    }

    if (result.hasMatter && result.matterId) {
      try {
        // 4. Matter Information: label in one cell, value in the next.
        await this.page
          .goto(`${LAWMATICS_URL}/matters/${result.matterId}/details`, {
            waitUntil: 'domcontentloaded',
            timeout: 20_000,
          })
          .catch(() => {})
        await this.page
          .getByText('Matter Information')
          .first()
          .waitFor({ timeout: 8000 })
          .catch(() => {})
        const infoVisible = await this.page
          .getByText('Matter Information')
          .first()
          .isVisible()
          .catch(() => false)
        if (!infoVisible) {
          const bodyText = await this.page.locator('body').innerText().catch(() => '')
          result.debugDetails =
            `url=${this.page.url()} info=false text=` +
            bodyText.replace(/\s+/g, ' ').slice(0, 300)
        }

        result.matterOwner = await this._readMatterField('Matter Owner')
        result.leadAttorney = await this._readMatterField('Lead Attorney')
        result.originatingAttorney = await this._readMatterField('Originating Attorney')
        result.assignedStaff = await this._readMatterField('Assigned Staff')
        result.stage = await this._readMatterField('Stage')
        result.status = await this._readMatterField('Status')

        const title = await this.page.locator('h1').first().innerText().catch(() => '')
        result.matterTitle = title.trim() || result.matterTitles[0] || null

        // 5. Activity log: who created the matter (the CX owner convention).
        await this.page
          .goto(`${LAWMATICS_URL}/matters/${result.matterId}/activities`, {
            waitUntil: 'domcontentloaded',
            timeout: 20_000,
          })
          .catch(() => {})
        await this.page.waitForTimeout(1200)
        const createdByBlock = this.page
          .locator(':text("Matter Created")')
          .locator('xpath=following::*[contains(text(),"Created By")][1]/..')
        const createdByText = (await createdByBlock.innerText().catch(() => '')) || ''
        const createdBy = createdByText
          .replace(/.*Created By\s*-\s*/s, '')
          .split('\n')[0]
          .trim()
        result.createdBy = createdBy || null

        // Leave the browser on the contact record: Create Matter starts there.
        await this.page
          .goto(`${LAWMATICS_URL}/contacts/${result.contactId}/index`, {
            waitUntil: 'domcontentloaded',
            timeout: 20_000,
          })
          .catch(() => {})
      } catch {
        // Keep the partial result rather than failing the whole check.
      }
    }

    this.matterOpen = result.hasMatter
    this._emit(
      'contact_checked',
      `Contact ${result.contactName || phone}: ${
        result.hasMatter ? `${result.matterCount} matter(s)` : 'no matter'
      }`,
    )
    return result
  }

  // ── Ensure contact and matter ──────────────────────────────────────
  // Used by the Call Copilot "Check Lawmatics" button. It looks the person up
  // by phone and, when given, by name, creates the contact if neither finds a
  // record, and creates a matter when the contact has none. It never opens the
  // form; the caller decides when to do that.
  async ensureMatter({
    phone = '',
    name = '',
    testMode = false,
    caseTitle,
    leadAttorney,
    contact = {},
  } = {}) {
    if (!this.loggedIn) throw new Error('Not logged in')
    const check = await this.checkContact(phone, name)

    if (check.found && check.hasMatter) {
      this._emit(
        'matter_created',
        `Matter already exists: ${check.matterTitle || check.matterId}`,
      )
      return { created: false, existing: true, contactId: check.contactId, check }
    }

    const parts = String(name || check.contactName || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)

    if (!check.found) {
      const firstName = contact.firstName || parts[0] || ''
      const lastName = contact.lastName || parts.slice(1).join(' ')
      if (!firstName) {
        throw new Error('A name is required to create a new contact')
      }
      await this.createContact({
        firstName,
        lastName,
        company: contact.company || '',
        email: contact.email || '',
        phone,
      })
    }

    // createMatter starts from the contact record, which carries the Create
    // Matter button. checkContact leaves the page on a matter or the contact
    // index, so land on the contact record again.
    if (check.contactId) {
      this.page = this.mainPage()
      await this.page
        .goto(`${LAWMATICS_URL}/contacts/${check.contactId}/index`, {
          waitUntil: 'domcontentloaded',
          timeout: 20_000,
        })
        .catch(() => {})
      await this.page.waitForTimeout(1500)
    }

    const matter = await this.createMatter({
      caseTitle,
      testMode,
      leadAttorney,
      associatedContact: check.contactName || name || undefined,
    })
    return {
      created: true,
      existing: false,
      contactId: check.contactId,
      matterId: matter.matterId,
      title: matter.title,
      unconfirmed: matter.unconfirmed,
      check,
    }
  }

  // ── Create contact ─────────────────────────────────────────────────

  async createContact({ firstName, lastName, company, email, phone, address }) {
    if (!this.loggedIn) throw new Error('Not logged in')
    this.page = this.mainPage()
    this._emit('creating_contact', `Creating contact: ${firstName} ${lastName}`)

    // Navigate to contacts and click Create New Contact
    await this.page.goto(`${LAWMATICS_URL}/contacts`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await this.page.waitForTimeout(1500)

    // Click the button to create a new contact
    const newContactBtn = this.page.locator(
      'button:has-text("Create New Contact"), button:has-text("New Contact"), a:has-text("Create New Contact"), a:has-text("New Contact")'
    ).first()
    await newContactBtn.click()
    await this.page.waitForTimeout(2000)

    // Select Contact Type: Client
    await this._fillByLabel('Select Contact Type', 'Client', 'select')
    await this.page.waitForTimeout(500)

    // Fill contact fields
    await this._fillByLabel('First Name', firstName, 'text')
    await this._fillByLabel('Last Name', lastName, 'text')
    if (company) await this._fillByLabel('Company Name', company, 'text')
    if (email) await this._fillByLabel('Email Address (Primary)', email, 'text')
    if (phone) await this._fillByLabel('Phone Number (Primary)', phone, 'text')

    // Address fields
    if (address) {
      if (address.street) await this._fillByLabel('Street', address.street, 'text')
      if (address.city) await this._fillByLabel('City', address.city, 'text')
      if (address.state) await this._fillByLabel('State', address.state, 'text')
      // Country defaults to United States
      await this._fillByLabel('Country', 'United States', 'select').catch(() => {})
      if (address.zip) await this._fillByLabel('Zip Code', address.zip, 'text')
    }

    // Click Save and Go To
    const saveBtn = this.page.locator(
      'button:has-text("Save and Go To"), button:has-text("SAVE AND GO TO"), button:has-text("Save & Go To")'
    ).first()
    await saveBtn.click()
    await this.page.waitForLoadState('domcontentloaded').catch(() => {})
    await this.page.waitForTimeout(2000)

    this.contactCreated = true
    this._emit('contact_created', `Contact created: ${firstName} ${lastName}`)
    return { created: true, name: `${firstName} ${lastName}` }
  }

  // ── Create matter ──────────────────────────────────────────────────

  async createMatter({
    caseTitle,
    testMode = false,
    practiceArea = 'Plaintiff Employment Law',
    matterOwner = 'Ivi Malotana',
    leadAttorney = 'Josh White',
    pipelineStage = 'Intake Scheduled',
    associatedContact,
  } = {}) {
    if (!this.loggedIn) throw new Error('Not logged in')

    // Determine case title
    let title = caseTitle
    if (testMode && !caseTitle) {
      const num = this._incrementCounter()
      title = `Ivi Malotana Test ${num}`
    }
    if (!title) throw new Error('Case title is required (or enable testMode)')

    this.page = this.mainPage()
    this._emit('creating_matter', `Creating matter: ${title}`)

    // The contact record carries the Create Matter button.
    const createBtn = this.page.getByRole('button', { name: 'Create Matter' }).first()
    if (await createBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await createBtn.click()
    } else {
      const fallback = this.page
        .locator(
          'button:has-text("Create Matter"), button:has-text("New Matter"), a:has-text("Create Matter"), a:has-text("New Matter")',
        )
        .first()
      await fallback.click()
    }
    await this.page.waitForTimeout(1800)

    await this.page
      .getByPlaceholder(/case title/i)
      .first()
      .fill(title)
      .catch(() => this._fillByLabel('Case Title', title, 'text'))

    // These are react-selects, not native selects: clicking and typing is the
    // path that works in the live tenant. The stage matters now that Pursuing
    // has been removed from the tenant, so confirm it and report a miss instead
    // of silently saving a matter with no stage.
    const unconfirmed = []
    for (const [label, value] of [
      ['PRACTICE AREA', practiceArea],
      ['MATTER OWNER', matterOwner],
      ['LEAD ATTORNEY', leadAttorney],
      ['PIPELINE/STAGE', pipelineStage],
    ]) {
      if (!value) continue
      const picked = await this._pickReactSelect(label, value).catch(() => false)
      if (!picked) {
        await this._reactSelectPick(label, value).catch(() => {})
        if (label === 'PIPELINE/STAGE') unconfirmed.push(`${label}: ${value}`)
      }
    }

    // Associated Contact
    if (associatedContact) {
      await this._fillByLabel('Associated Contact', associatedContact, 'text').catch(() =>
        this._fillByLabel('Associated Contact/Company', associatedContact, 'text').catch(() => {}),
      )
      await this.page.waitForTimeout(1000)
      const dropdown = this.page.locator(`text="${associatedContact}"`).first()
      if (await dropdown.isVisible().catch(() => false)) await dropdown.click()
    }

    await this.page.waitForTimeout(500)

    const saveBtn = this.page.getByRole('button', { name: /^Save And Go To$/i }).first()
    await Promise.all([
      this.page.waitForURL(/\/matters\/\d+\//, { timeout: 20_000 }).catch(() => null),
      (async () => {
        if (await saveBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
          await saveBtn.click()
        } else {
          await this.page
            .locator('button:has-text("Save and Go To"), button:has-text("Save & Go To")')
            .first()
            .click()
        }
      })(),
    ])
    await this.page.waitForTimeout(1500)

    this.matterId = this.page.url().match(/\/matters\/(\d+)\//)?.[1] || null
    this.matterOpen = true
    this.syncedFields = new Set()
    this._emit(
      'matter_created',
      unconfirmed.length > 0
        ? `Matter created: ${title} — check ${unconfirmed.join(', ')} in Lawmatics`
        : `Matter created: ${title}`,
    )
    return { created: true, title, matterId: this.matterId, unconfirmed }
  }

  // ── Open intake form ───────────────────────────────────────────────

  async openIntakeForm() {
    if (!this.matterOpen) throw new Error('No matter open — create a matter first')
    this.page = this.mainPage()
    this._emit('opening_form', 'Opening intake form...')

    const formName = 'Laurel Employment Law Intake Form v2'

    // 1. Open Form on the matter.
    const openFormLink = this.page.getByRole('link', { name: 'Open Form' }).first()
    if (await openFormLink.isVisible({ timeout: 5000 }).catch(() => false)) {
      await openFormLink.click()
    } else {
      await this.page
        .locator('button:has-text("Open Form"), a:has-text("Open Form"), button:has-text("Open Custom Form")')
        .first()
        .click()
    }
    await this.page.waitForTimeout(1800)

    // 2. Select the custom form.
    const combo = this.page.getByRole('combobox', { name: /select custom form/i }).first()
    if (await combo.isVisible({ timeout: 5000 }).catch(() => false)) {
      await combo.click()
      await this.page.keyboard.type(formName, { delay: 30 })
      await this.page.waitForTimeout(400)
      await this.page.keyboard.press('Enter')
      await this.page.waitForTimeout(400)
    }

    // 3. OPEN launches the form in a new tab.
    const openBtn = this.page.getByRole('button', { name: /^OPEN$/i }).first()
    const [popup] = await Promise.all([
      this.context.waitForEvent('page', { timeout: 15_000 }).catch(() => null),
      openBtn.click({ timeout: 10_000 }).catch(() => {}),
    ])

    if (popup) {
      this.formPage = popup
      this.page = popup
      await popup.waitForLoadState('domcontentloaded').catch(() => {})
    } else {
      await this.page.waitForLoadState('domcontentloaded').catch(() => {}).catch(() => {})
      this.formPage = this.page
    }
    await this.page.waitForTimeout(1200)

    this.formOpen = true
    this._emit('form_open', `Intake form open — ${formName}`)
    return { opened: true, matterId: this.matterId }
  }

  // ── Form helpers (verified against the live intake form) ───────────

  _normLabel(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/^•\s*/, '')
      .replace(/[?:]\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  _lawmaticsDate(value) {
    const raw = String(value || '').trim()
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (iso) return `${iso[2]}/${iso[3]}/${iso[1]}`
    return raw
  }

  async _reactSelectPick(labelText, value) {
    const label = this.page.locator('label').filter({ hasText: labelText }).first()
    const combo = label.locator('xpath=following::div[contains(@class,"Select")][1]').first()
    await combo.click({ timeout: 10_000 })
    await this.page.keyboard.type(String(value), { delay: 30 })
    await this.page.waitForTimeout(400)
    await this.page.keyboard.press('Enter')
    await this.page.waitForTimeout(200)
  }

  // Playwright-level react-select pick with reporting. Used as the fallback for
  // dropdowns the in-page bulk pass could not set, such as the async-loaded
  // Tags and Owned By lists.
  async _pickReactSelect(labelText, value) {
    const wanted = String(value || '').trim()
    if (!wanted) return false
    try {
      const label = this.page.locator('label').filter({ hasText: labelText }).first()
      if (!(await label.isVisible().catch(() => false))) return false
      const combo = label
        .locator(
          'xpath=following::div[contains(@class,"Select") and not(contains(@class,"Select-input"))][1]',
        )
        .first()
      if (!(await combo.isVisible().catch(() => false))) return false
      await combo.scrollIntoViewIfNeeded().catch(() => {})
      await combo.click()
      await this.page.keyboard.type(wanted, { delay: 30 })
      await this.page.waitForTimeout(400)
      await this.page.keyboard.press('Enter')
      await this.page.waitForTimeout(500)
      const text = (await combo.innerText().catch(() => '')).toLowerCase()
      return text.includes(wanted.toLowerCase().slice(0, 6))
    } catch {
      return false
    }
  }

  async _pickDate(labelText, value) {
    const wanted = this._lawmaticsDate(value)
    const input = this.page
      .locator(`label:has-text("${labelText}")`)
      .locator('xpath=following::input[1]')
      .first()
    await input.click({ timeout: 5000 })
    await this.page.keyboard.type(wanted, { delay: 40 })
    await this.page.keyboard.press('Enter').catch(() => {})
    await this.page.keyboard.press('Tab').catch(() => {})
    await this.page.waitForTimeout(300)
    const applied = await input.inputValue().catch(() => '')
    if (!applied.trim()) {
      // Some pickers only commit on blur; try the day cell for today's month.
      await this.page.keyboard.press('Escape').catch(() => {})
    }
    return applied.trim() || wanted
  }

  // Fills text/textarea fields with the native value setter and dropdowns
  // through the react-select onChange prop. This is the approach that was
  // verified live: ~50 logical fields in two passes instead of one round trip
  // each.
  async _bulkFillFields(fields) {
    if (!fields.length) return { filled: [], missed: [], dates: [] }
    return this.page.evaluate((items) => {
      const norm = (s) =>
        String(s || '')
          .toLowerCase()
          .replace(/^•\s*/, '')
          .replace(/[?:]\s*$/, '')
          .replace(/\s+/g, ' ')
          .trim()

      const matches = (labelText, wanted) => {
        const a = norm(labelText)
        const b = norm(wanted)
        if (!a || !b) return false
        return a === b || a.startsWith(b) || (b.length >= 8 && b.startsWith(a))
      }

      const labels = Array.from(document.querySelectorAll('label'))
      const findLabel = (wanted) => labels.find((l) => matches(l.innerText, wanted)) || null

      const setVal = (el, v) => {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      }

      const fieldFor = (lab) =>
        lab.parentElement?.querySelector('input:not([type=hidden]), textarea') ||
        lab.nextElementSibling?.querySelector('input:not([type=hidden]), textarea') ||
        null

      const findFiber = (n) => {
        const key = Object.keys(n).find(
          (x) => x.startsWith('__reactFiber') || x.startsWith('__reactInternalInstance'),
        )
        return key ? n[key] : null
      }

      const pickSelect = (lab, option) => {
        const next = lab.nextElementSibling
        const holder =
          lab.parentElement?.querySelector('.Select, [class*="Select__"]') ||
          (next && next.classList?.contains('Select') ? next : next?.querySelector?.('.Select, [class*="Select__"]'))
        if (!holder) return false

        let node = findFiber(holder)
        let props = null
        while (node) {
          const p = node.memoizedProps || node.pendingProps
          if (p && p.onChange && p.options) {
            props = p
            break
          }
          node = node.return
        }
        if (!props) return false

        const wanted = norm(option)
        const options = props.options || []
        const choice =
          options.find((o) => norm(o.label) === wanted) ||
          options.find((o) => norm(o.label).includes(wanted)) ||
          options.find((o) => wanted.includes(norm(o.label)) && norm(o.label))

        if (!choice) return false
        if (Array.isArray(props.value)) {
          const current = props.value || []
          if (!current.find((x) => x.value === choice.value)) props.onChange([...current, choice])
        } else {
          props.onChange(choice)
        }
        return true
      }

      const filled = []
      const missed = []
      const dates = []

      for (const item of items) {
        const label = findLabel(item.label)
        if (!label) {
          missed.push(item.label)
          continue
        }
        if (item.type === 'date') {
          dates.push(item.label)
          continue
        }
        if (item.type === 'select') {
          if (pickSelect(label, String(item.value))) filled.push(item.label)
          else missed.push(item.label)
          continue
        }
        const el = fieldFor(label)
        if (!el) {
          missed.push(item.label)
          continue
        }
        setVal(el, String(item.value))
        filled.push(item.label)
      }

      return { filled, missed, dates }
    }, fields)
  }

  // Fill children inside the block that follows their parent label. Scoping
  // matters because a dozen reveals share the label "Additional Information".
  async _fillChildrenUnder(parentLabel, children) {
    if (!children.length) return { filled: [], missed: [], dates: [] }

    return this.page.evaluate(
      ({ parent, kids }) => {
        const norm = (s) =>
          String(s || '')
            .toLowerCase()
            .replace(/^•\s*/, '')
            .replace(/[?:]\s*$/, '')
            .replace(/\s+/g, ' ')
            .trim()
        const near = (a, b) => {
          if (!a || !b) return false
          return a.includes(b) || (b.length >= 6 && b.includes(a))
        }

        const labels = Array.from(document.querySelectorAll('label'))
        const parentIndex = labels.findIndex((l) => near(norm(l.innerText), norm(parent)))
        if (parentIndex < 0) return { filled: [], missed: kids.map((k) => k.label), dates: [] }

        const setVal = (el, v) => {
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
          Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
          el.dispatchEvent(new Event('input', { bubbles: true }))
          el.dispatchEvent(new Event('change', { bubbles: true }))
        }
        const findFiber = (n) => {
          const key = Object.keys(n).find(
            (x) => x.startsWith('__reactFiber') || x.startsWith('__reactInternalInstance'),
          )
          return key ? n[key] : null
        }
        const pickSelect = (lab, option) => {
          const next = lab.nextElementSibling
          const holder =
            lab.parentElement?.querySelector('.Select, [class*="Select__"]') ||
            (next && next.classList?.contains('Select') ? next : next?.querySelector?.('.Select, [class*="Select__"]'))
          if (!holder) return false
          let node = findFiber(holder)
          let props = null
          while (node) {
            const p = node.memoizedProps || node.pendingProps
            if (p && p.onChange && p.options) {
              props = p
              break
            }
            node = node.return
          }
          if (!props) return false
          const wanted = norm(option)
          const choice =
            (props.options || []).find((o) => norm(o.label) === wanted) ||
            (props.options || []).find((o) => norm(o.label).includes(wanted))
          if (!choice) return false
          if (Array.isArray(props.value)) {
            const current = props.value || []
            if (!current.find((x) => x.value === choice.value)) props.onChange([...current, choice])
          } else {
            props.onChange(choice)
          }
          return true
        }

        const filled = []
        const missed = []
        const dates = []
        let cursor = parentIndex

        for (const kid of kids) {
          let index = -1
          for (let i = cursor + 1; i < labels.length; i++) {
            if (near(norm(labels[i].innerText), norm(kid.label))) {
              index = i
              break
            }
          }
          if (index < 0) {
            missed.push(kid.label)
            continue
          }
          cursor = index
          const label = labels[index]
          if (kid.type === 'date') {
            dates.push({ label: kid.label, value: kid.value })
            continue
          }
          if (kid.type === 'select') {
            if (pickSelect(label, String(kid.value))) filled.push(kid.label)
            else missed.push(kid.label)
            continue
          }
          const input =
            label.parentElement?.querySelector('input:not([type=hidden]), textarea') ||
            label.nextElementSibling?.querySelector('input:not([type=hidden]), textarea')
          if (!input) {
            missed.push(kid.label)
            continue
          }
          setVal(input, String(kid.value))
          filled.push(kid.label)
        }

        return { filled, missed, dates }
      },
      { parent: parentLabel, kids: children },
    )
  }

  // Parents first, then their revealed children, because React only mounts the
  // children after the parent value commits.
  async _applyReveals(fields) {
    const results = []
    for (const rule of REVEAL_RULES) {
      const parent = fields.find(
        (f) =>
          this._normLabel(f.label).includes(this._normLabel(rule.parent)) ||
          this._normLabel(rule.parent).includes(this._normLabel(f.label)),
      )
      if (!parent) continue

      const wanted = String(parent.value).trim().toLowerCase()
      const trigger = rule.byValue
        ? Object.entries(rule.byValue).find(([key]) => key.toLowerCase() === wanted)?.[1]
        : rule.children
      if (!trigger) continue

      const children = trigger
        .map((label) => {
          const field = fields.find(
            (f) =>
              this._normLabel(f.label).includes(this._normLabel(label)) ||
              this._normLabel(label).includes(this._normLabel(f.label)),
          )
          return field ? { label: field.label, value: field.value, type: field.type } : null
        })
        .filter(Boolean)

      if (!children.length) continue

      // Wait for at least one child to mount. Hidden children are removed from
      // the DOM, so this is the honest signal the reveal happened.
      await this.page
        .waitForFunction(
          ({ parentLabel, childLabels }) => {
            const norm = (s) =>
              String(s || '')
                .toLowerCase()
                .replace(/^•\s*/, '')
                .replace(/[?:]\s*$/, '')
                .replace(/\s+/g, ' ')
                .trim()
            const labels = Array.from(document.querySelectorAll('label')).map((l) => norm(l.innerText))
            const p = norm(parentLabel)
            const start = labels.findIndex((l) => l.includes(p) || (p.length >= 6 && p.includes(l)))
            if (start < 0) return false
            return childLabels.some((c) => {
              const wanted = norm(c)
              return labels.slice(start + 1).some((l) => l.includes(wanted) || wanted.includes(l))
            })
          },
          { parentLabel: rule.parent, childLabels: children.map((c) => c.label) },
          { timeout: 5000 },
        )
        .catch(() => {})

      const result = await this._fillChildrenUnder(rule.parent, children)
      results.push(result)
    }
    return results
  }


  async fillIntakeField(labelText, value, fieldType = 'text') {
    if (!this.page) return { filled: false, label: labelText, reason: 'No page' }
    if (!value && value !== 0) return { filled: false, label: labelText, reason: 'Empty value' }
    this.useFormTab()

    const strValue = String(value)

    try {
      // Strategy 1: Playwright's getByLabel (most robust)
      const byLabel = this.page.getByLabel(labelText, { exact: false })
      if (await byLabel.first().isVisible({ timeout: 2000 }).catch(() => false)) {
        await this._fillElement(byLabel.first(), strValue, fieldType)
        this.syncedFields.add(labelText)
        return { filled: true, label: labelText }
      }
    } catch { /* try next strategy */ }

    try {
      // Strategy 2: Find label element, then its associated input
      const label = this.page.locator(`label:has-text("${labelText}")`).first()
      if (await label.isVisible({ timeout: 1500 }).catch(() => false)) {
        const forAttr = await label.getAttribute('for')
        if (forAttr) {
          const input = this.page.locator(`#${CSS.escape(forAttr)}`)
          if (await input.isVisible().catch(() => false)) {
            await this._fillElement(input, strValue, fieldType)
            this.syncedFields.add(labelText)
            return { filled: true, label: labelText }
          }
        }
        // No for attribute — try sibling/child input
        const sibling = label.locator('~ input, ~ select, ~ textarea, + input, + select, + textarea').first()
        if (await sibling.isVisible().catch(() => false)) {
          await this._fillElement(sibling, strValue, fieldType)
          this.syncedFields.add(labelText)
          return { filled: true, label: labelText }
        }
      }
    } catch { /* try next strategy */ }

    try {
      // Strategy 3: Find by text content near an input (Lawmatics uses div-based labels)
      const textEl = this.page.locator(`text="${labelText}"`).first()
      if (await textEl.isVisible({ timeout: 1500 }).catch(() => false)) {
        // Look for the nearest input/select/textarea after this text
        const parent = textEl.locator('..')
        const input = parent.locator('input, select, textarea').first()
        if (await input.isVisible().catch(() => false)) {
          await this._fillElement(input, strValue, fieldType)
          this.syncedFields.add(labelText)
          return { filled: true, label: labelText }
        }
      }
    } catch { /* fallback failed */ }

    try {
      // Strategy 4: Try partial text match for very long labels
      const shortLabel = labelText.slice(0, 40)
      const partial = this.page.locator(`text=/${shortLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/i`).first()
      if (await partial.isVisible({ timeout: 1500 }).catch(() => false)) {
        const parent = partial.locator('..')
        const input = parent.locator('input, select, textarea').first()
        if (await input.isVisible().catch(() => false)) {
          await this._fillElement(input, strValue, fieldType)
          this.syncedFields.add(labelText)
          return { filled: true, label: labelText }
        }
      }
    } catch { /* all strategies exhausted */ }

    return { filled: false, label: labelText, reason: 'Field not found' }
  }

  async _fillElement(locator, value, fieldType) {
    const tag = await locator.evaluate(el => el.tagName.toLowerCase())
    const type = await locator.evaluate(el => (el.type || '').toLowerCase())

    if (tag === 'select' || fieldType === 'select') {
      // Try selecting by label first, then by value
      try {
        await locator.selectOption({ label: value })
      } catch {
        try { await locator.selectOption({ value }) } catch {
          // For custom dropdowns (not native select), try clicking and selecting
          await locator.click()
          await this.page.waitForTimeout(500)
          const option = this.page.locator(`text="${value}"`).first()
          if (await option.isVisible({ timeout: 2000 }).catch(() => false)) {
            await option.click()
          }
        }
      }
    } else if (type === 'date' || fieldType === 'date') {
      await locator.fill(value)
    } else {
      await locator.fill(value)
    }

    await this.page.waitForTimeout(200)
  }

  // ── Batch fill intake fields ───────────────────────────────────────

  async fillIntakeFields(fields) {
    const results = []
    for (const { label, value, type } of fields) {
      if (!value && value !== 0) continue
      const result = await this.fillIntakeField(label, value, type || 'text')
      results.push(result)
      await this.page.waitForTimeout(300)
    }
    return results
  }

  // ── Fill pre-fill constants ────────────────────────────────────────

  async prefillStandards() {
    this._emit('prefilling', 'Setting standard pre-fill fields...')
    const results = []
    for (const [label, value] of Object.entries(PREFILL_CONSTANTS)) {
      const result = await this.fillIntakeField(label, value, 'select')
      results.push(result)
    }
    this._emit('prefilled', 'Standard fields pre-filled')
    return results
  }

  // ── Map our form state keys to Lawmatics labels and fill ───────────

  async syncFormState(formState) {
    this.useFormTab()
    this._emit('syncing', `Syncing ${Object.keys(formState).length} fields...`)

    const fields = []
    for (const [key, value] of Object.entries(formState)) {
      if (!value || value === '') continue
      const mapping = FIELD_TO_LABEL[key]
      if (mapping) fields.push({ label: mapping.label, value, type: mapping.type })
    }

    // Firm defaults: document type is always 45%, intake specialist is Nicole.
    for (const [key, preset] of Object.entries(FORM_DEFAULTS)) {
      const mapping = FIELD_TO_LABEL[key]
      if (!mapping) continue
      const existing = fields.find((f) => f.label === mapping.label)
      if (!existing) {
        fields.push({ label: mapping.label, value: preset.value, type: mapping.type })
      } else if (preset.force) {
        existing.value = preset.value
      }
    }

    if (fields.length === 0) {
      this._emit('synced', 'No fields to sync')
      return []
    }

    // Which children will be mounted only after their parent is set.
    const revealed = new Set()
    for (const rule of REVEAL_RULES) {
      const parent = fields.find(
        (f) =>
          this._normLabel(f.label).includes(this._normLabel(rule.parent)) ||
          this._normLabel(rule.parent).includes(this._normLabel(f.label)),
      )
      if (!parent) continue
      const wanted = String(parent.value).trim().toLowerCase()
      const trigger = rule.byValue
        ? Object.entries(rule.byValue).find(([key]) => key.toLowerCase() === wanted)?.[1]
        : rule.children
      if (!trigger) continue
      for (const label of trigger) revealed.add(this._normLabel(label))
    }
    const isRevealed = (label) => {
      const wanted = this._normLabel(label)
      for (const child of revealed) {
        if (wanted.includes(child) || child.includes(wanted)) return true
      }
      return false
    }

    const filled = new Set()
    const mark = (label) => {
      filled.add(this._normLabel(label))
      this.syncedFields.add(label)
    }

    // Wave 1: parents and always-visible fields.
    const wave1 = fields.filter((f) => f.type !== 'date' && !isRevealed(f.label))
    const bulk = await this._bulkFillFields(wave1)
    bulk.filled.forEach(mark)

    // Wave 2: parents first, then their children once React mounts them.
    const reveals = await this._applyReveals(fields)
    for (const result of reveals) result.filled.forEach(mark)

    // Wave 3: dates, now that conditional date fields exist.
    for (const field of fields.filter((f) => f.type === 'date')) {
      const applied = await this._pickDate(field.label, field.value).catch(() => null)
      if (applied) mark(field.label)
    }

    // Wave 4: per-field fallback for anything still missing. Selects go through
    // the click/type picker because the in-page pass cannot reach async options
    // such as Tags.
    for (const field of fields) {
      if (field.type === 'date') continue
      if (filled.has(this._normLabel(field.label))) continue
      if (field.type === 'select') {
        const ok = await this._pickReactSelect(field.label, field.value)
        if (ok) mark(field.label)
        continue
      }
      const result = await this.fillIntakeField(field.label, field.value, field.type)
      if (result.filled) mark(field.label)
    }

    this._emit('synced', `Synced ${filled.size}/${fields.length} fields`)
    return fields.map((f) => ({ filled: filled.has(this._normLabel(f.label)), label: f.label }))
  }

  // ── Send retainer ──────────────────────────────────────────────────

  async sendRetainer(attorney = 'Josh White', template = 'Laurel Retainer Agreement v13') {
    if (!this.matterOpen) throw new Error('No matter open')
    this.page = this.mainPage()
    this._emit('sending_retainer', 'Sending retainer document...')

    // Step 1: Click "Send Doc"
    const sendDocBtn = this.page.locator(
      'button:has-text("Send Doc"), a:has-text("Send Doc"), button:has-text("Send Document")'
    ).first()
    const hasSendDoc = await sendDocBtn.isVisible({ timeout: 5000 }).catch(() => false)
    if (!hasSendDoc) {
      this._emit('retainer_error', '"Send Doc" button not found — may need manual action')
      return { sent: false, reason: 'Send Doc button not found' }
    }
    await sendDocBtn.click()
    await this.page.waitForTimeout(2000)

    // Step 2: Click "Send Immediately"
    const sendImmBtn = this.page.locator(
      'button:has-text("Send Immediately"), a:has-text("Send Immediately")'
    ).first()
    const hasSendImm = await sendImmBtn.isVisible({ timeout: 5000 }).catch(() => false)
    if (hasSendImm) {
      await sendImmBtn.click()
      await this.page.waitForTimeout(2000)
    }

    // Step 3: Select attorney under ROLES
    if (attorney) {
      await this._fillByLabel('Roles', attorney, 'select').catch(() => {
        // Try clicking the roles area and selecting
        this.page.locator(`text="${attorney}"`).first().click().catch(() => {})
      })
      await this.page.waitForTimeout(500)
    }

    // Step 4: Select template
    if (template) {
      // Look for template selector/dropdown
      const templateOption = this.page.locator(`text="${template}"`).first()
      const hasTemplate = await templateOption.isVisible({ timeout: 3000 }).catch(() => false)
      if (hasTemplate) {
        await templateOption.click()
        await this.page.waitForTimeout(500)
      }
    }

    // Step 5: Confirm/Send
    const confirmBtn = this.page.locator(
      'button:has-text("Send"), button:has-text("Confirm")'
    ).last()
    const hasConfirm = await confirmBtn.isVisible({ timeout: 3000 }).catch(() => false)
    if (hasConfirm) {
      await confirmBtn.click()
      await this.page.waitForTimeout(2000)
    }

    this._emit('retainer_sent', `Retainer sent — ${template} | ${attorney}`)
    return { sent: true, attorney, template }
  }

  // ── Submit the intake form ─────────────────────────────────────────

  async submitForm() {
    if (!this.formOpen) throw new Error('Intake form not open')
    this.useFormTab()
    this._emit('submitting', 'Submitting intake form...')

    const submitBtn = this.page.locator(
      'button:has-text("Submit"), input[type="submit"]:has-text("Submit")'
    ).first()
    const hasSubmit = await submitBtn.isVisible({ timeout: 5000 }).catch(() => false)
    if (!hasSubmit) {
      this._emit('submit_error', 'Submit button not found')
      return { submitted: false, reason: 'Submit button not found' }
    }

    await submitBtn.click()
    await this.page.waitForTimeout(3000)
    await this.page.waitForLoadState('domcontentloaded').catch(() => {})

    this.formOpen = false
    this._emit('submitted', 'Intake form submitted')
    return { submitted: true }
  }

  // ── Save the intake form without submitting it ─────────────────────
  async saveForm() {
    if (!this.formOpen) throw new Error('Intake form not open')
    this.useFormTab()
    this._emit('saving_form', 'Saving intake form...')

    // This intake form auto-saves on every change. An explicit save button is
    // not always present; the "Form Saved" badge is the confirmation.
    const saveBtn = this.page
      .locator('button:has-text("Save and Go To"), button:has-text("Save & Go To")')
      .first()
    if (await saveBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await saveBtn.click()
      await this.page.waitForTimeout(2000)
      await this.page.waitForLoadState('domcontentloaded').catch(() => {}).catch(() => {})
      this._emit('form_saved', 'Intake form saved')
      return { saved: true }
    }

    const badge = this.page.getByText(/Form Saved/i).first()
    if (await badge.isVisible({ timeout: 8000 }).catch(() => false)) {
      this._emit('form_saved', 'Intake form saved automatically')
      return { saved: true, autoSaved: true }
    }

    this._emit('save_error', 'Form save state not confirmed')
    return { saved: false, reason: 'No save button and no Form Saved indicator' }
  }

  // ── Send the completed intake form to the lawyers ──────────────────
  //
  // The transcript goes into the free-text field under the severance
  // question. If the configured label is not found, the first textarea after
  // the severance control is used. Then the form is saved and the Lawmatics
  // send button delivers it by email.
  async sendToLawyers(transcript, fieldLabel = 'Eve agent ran transcript output') {
    if (!this.formOpen) throw new Error('Intake form not open')
    if (!transcript || !transcript.trim()) throw new Error('No transcript to send')

    this.useFormTab()
    this._emit('sending_to_lawyers', 'Adding the call transcript and sending to the lawyers...')

    let filled = false
    try {
      const result = await this.fillIntakeField(fieldLabel, transcript, 'textarea')
      filled = result.filled === true
    } catch { /* fall through to the severance-adjacent field */ }

    if (!filled) {
      filled = await this._fillTranscriptBelowSeverance(transcript)
    }

    const saved = await this.saveForm()
    if (!saved.saved) {
      this._emit('send_to_lawyers_error', saved.reason || 'Could not save the intake form')
      return { sent: false, filled, saved: false, reason: saved.reason }
    }

    const sendBtn = this.page.locator(
      'button:has-text("Send to Lawyer"), button:has-text("Send to Attorney"), button:has-text("Send to Lawyers"), button:has-text("Send Form"), button:has-text("Send")'
    ).first()
    const hasSend = await sendBtn.isVisible({ timeout: 5000 }).catch(() => false)
    if (!hasSend) {
      this._emit('send_to_lawyers_error', 'Send button not found')
      return { sent: false, filled, saved: true, reason: 'Send button not found' }
    }

    await sendBtn.click()
    await this.page.waitForTimeout(2500)
    await this.page.waitForLoadState('domcontentloaded').catch(() => {})
    this._emit('sent_to_lawyers', 'Intake form sent to the lawyers')
    return { sent: true, filled, saved: true }
  }

  async _fillTranscriptBelowSeverance(transcript) {
    try {
      const severance = this.page.getByLabel(/severance/i).first()
      if (await severance.isVisible({ timeout: 2000 }).catch(() => false)) {
        const textarea = severance.locator('xpath=following::textarea[1]')
        if (await textarea.isVisible({ timeout: 2000 }).catch(() => false)) {
          await textarea.fill(transcript)
          return true
        }
      }
    } catch { /* next */ }

    try {
      const severanceLabel = this.page.locator('label:has-text("severance"), label:has-text("Severance")').first()
      if (await severanceLabel.isVisible({ timeout: 2000 }).catch(() => false)) {
        const textarea = severanceLabel.locator('xpath=following::textarea[1]')
        if (await textarea.isVisible({ timeout: 2000 }).catch(() => false)) {
          await textarea.fill(transcript)
          return true
        }
      }
    } catch { /* give up */ }

    return false
  }

  // ── Helper: fill by label text (for contact/matter forms) ──────────

  async _fillByLabel(labelText, value, fieldType = 'text') {
    // Try getByLabel first
    try {
      const el = this.page.getByLabel(labelText, { exact: false }).first()
      if (await el.isVisible({ timeout: 2000 }).catch(() => false)) {
        await this._fillElement(el, value, fieldType)
        return true
      }
    } catch { /* next */ }

    // Try label locator
    try {
      const label = this.page.locator(`label:has-text("${labelText}")`).first()
      if (await label.isVisible({ timeout: 1500 }).catch(() => false)) {
        const forId = await label.getAttribute('for')
        if (forId) {
          const input = this.page.locator(`#${CSS.escape(forId)}`)
          if (await input.isVisible().catch(() => false)) {
            await this._fillElement(input, value, fieldType)
            return true
          }
        }
      }
    } catch { /* next */ }

    // Try finding by text then sibling input
    try {
      const text = this.page.locator(`text="${labelText}"`).first()
      if (await text.isVisible({ timeout: 1500 }).catch(() => false)) {
        const parent = text.locator('..')
        const input = parent.locator('input, select, textarea').first()
        if (await input.isVisible().catch(() => false)) {
          await this._fillElement(input, value, fieldType)
          return true
        }
      }
    } catch { /* next */ }

    // Try getByPlaceholder
    try {
      const ph = this.page.getByPlaceholder(labelText, { exact: false }).first()
      if (await ph.isVisible({ timeout: 1000 }).catch(() => false)) {
        await this._fillElement(ph, value, fieldType)
        return true
      }
    } catch { /* next */ }

    return false
  }

  // ── Get current state ──────────────────────────────────────────────

  getState() {
    return {
      loggedIn: this.loggedIn,
      contactCreated: this.contactCreated,
      matterOpen: this.matterOpen,
      formOpen: this.formOpen,
      syncedFields: [...this.syncedFields],
      testCounter: this._readCounter(),
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────

  async close() {
    if (this.browser) {
      await this.browser.close().catch(() => {})
      this.browser = null
      this.context = null
      this.page = null
      this.matterTab = null
      this.formPage = null
      this.matterId = null
      this.loggedIn = false
      this.contactCreated = false
      this.matterOpen = false
      this.formOpen = false
    }
  }
}
