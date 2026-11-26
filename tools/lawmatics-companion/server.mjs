import { readFileSync, existsSync } from 'node:fs'
import { WebSocketServer } from 'ws'
import { LawmaticsAutomation, FIELD_TO_LABEL } from './lawmatics.mjs'

function loadEnv() {
  const envPath = new URL('.env', import.meta.url).pathname
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx < 1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    const val = trimmed.slice(eqIdx + 1).trim()
    if (!process.env[key]) process.env[key] = val
  }
}
loadEnv()

const PORT = parseInt(process.env.PORT || '6483', 10)
const LM_EMAIL = process.env.LAWMATICS_EMAIL
const LM_PASSWORD = process.env.LAWMATICS_PASSWORD
const TEST_MODE = process.env.TEST_MODE !== 'false'
const LEAD_ATTORNEY = process.env.LEAD_ATTORNEY || 'Josh White'
const GOOGLE_SSO = process.env.LAWMATICS_GOOGLE_SSO === 'true' || !LM_PASSWORD
// Google sign-in has to be visible: a headless window with no session would wait
// five minutes for a login nobody can complete.
const HEADLESS = process.env.HEADLESS === 'true' && !GOOGLE_SSO

if ((!LM_EMAIL || !LM_PASSWORD) && !GOOGLE_SSO) {
  console.error('ERROR: Set LAWMATICS_EMAIL and LAWMATICS_PASSWORD in .env, or set LAWMATICS_GOOGLE_SSO=true')
  process.exit(1)
}

const lm = new LawmaticsAutomation()
let currentClient = null

function broadcast(msg) {
  const data = JSON.stringify(msg)
  if (currentClient?.readyState === 1) currentClient.send(data)
}

lm.onStatus = (evt) => {
  console.log(`[lawmatics] ${evt.status}: ${evt.message || ''}`)
  broadcast({ type: 'status', ...evt })
}

async function ensureLoggedIn() {
  // The operator may close the companion's window between actions. A closed
  // persistent context leaves `browser` set, so check the window is still
  // alive before reusing it.
  if (!lm.isBrowserAlive()) {
    await lm.close().catch(() => {})
    await lm.launch(HEADLESS)
  }
  if (!lm.loggedIn) await lm.login(LM_EMAIL, LM_PASSWORD)
}

function mapFormStateToFields(formState) {
  const fields = []
  for (const [key, value] of Object.entries(formState)) {
    if (!value || value === '') continue
    const mapping = FIELD_TO_LABEL[key]
    if (mapping) {
      fields.push({ label: mapping.label, value, type: mapping.type })
    }
  }
  return fields
}

const wss = new WebSocketServer({ port: PORT })
console.log(`Laurel Companion listening on ws://localhost:${PORT}`)
console.log(`  Test mode: ${TEST_MODE}`)
console.log(`  Lead attorney: ${LEAD_ATTORNEY}`)
console.log(`  Sign-in: ${GOOGLE_SSO ? 'Google SSO (persistent profile)' : 'email/password'}`)

wss.on('connection', (ws) => {
  console.log('[ws] Client connected')
  currentClient = ws

  const state = lm.getState()
  ws.send(JSON.stringify({
    type: 'hello',
    commands: [
      'ping', 'login', 'open_browser', 'open_signin', 'search_contact', 'check_contact',
      'ensure_matter',
      'create_contact', 'create_matter', 'open_intake_form', 'fill_fields', 'prefill_standards',
      'send_retainer', 'submit_form', 'save_form', 'send_to_lawyers', 'sync_all',
      'full_workflow', 'get_status', 'close', 'draft_email', 'send_email', 'company_lookup',
    ],
  }))
  ws.send(JSON.stringify({
    type: 'status',
    ...state,
    status: state.loggedIn
      ? state.formOpen ? 'form_open'
        : state.matterOpen ? 'matter_created'
        : 'logged_in'
      : 'connected',
    message: state.loggedIn
      ? state.formOpen ? 'Intake form open'
        : state.matterOpen ? 'Matter open'
        : 'Logged into Lawmatics'
      : 'Connected — not logged in yet',
  }))

  ws.on('message', async (raw) => {
    let msg
    try {
      msg = JSON.parse(raw.toString())
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }))
      return
    }

    try {
      switch (msg.type) {
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }))
          break

        case 'company_lookup': {
          await ensureLoggedIn()
          const result = await lm.lookupCompany(msg.name)
          ws.send(JSON.stringify({ type: 'company_lookup_result', ...result }))
          break
        }

        case 'draft_email':
        case 'send_email': {
          await ensureLoggedIn()
          const result = await lm.draftEmail({
            to: msg.to,
            cc: msg.cc,
            subject: msg.subject,
            body: msg.body,
            send: msg.type === 'send_email',
          })
          ws.send(JSON.stringify({ type: 'draft_result', ...result }))
          break
        }

        case 'open_signin': {
          // Sign-in only: launch the window and land on Lawmatics, but do not
          // wait for the Google code or run any search. The operator uses this
          // window to stay signed in to Lawmatics, Eve and Scorpion.
          if (!lm.isBrowserAlive()) {
            await lm.close().catch(() => {})
            await lm.launch(HEADLESS)
          }
          await lm.openSignInPage()
          ws.send(JSON.stringify({
            type: 'status',
            status: 'connected',
            message: 'Sign-in window open — sign in to Lawmatics, Eve and Scorpion in this window',
          }))
          break
        }

        case 'open_browser': {
          await ensureLoggedIn()
          ws.send(JSON.stringify({
            type: 'status',
            status: 'logged_in',
            message: 'Lawmatics browser open and logged in',
          }))
          break
        }

        case 'login': {
          await ensureLoggedIn()
          ws.send(JSON.stringify({
            type: 'status',
            status: 'logged_in',
            message: 'Logged into Lawmatics',
          }))
          break
        }

        case 'search_contact': {
          await ensureLoggedIn()
          const result = await lm.searchContact(msg.phone)
          ws.send(JSON.stringify({
            type: 'search_result',
            found: result.found,
            phone: msg.phone,
          }))
          break
        }

        case 'check_contact': {
          await ensureLoggedIn()
          const result = await lm.checkContact(msg.phone, msg.name)
          ws.send(JSON.stringify({
            type: 'contact_check_result',
            ...result,
            message: result.found
              ? `${result.contactName || 'Contact'} found; ${result.hasMatter ? 'matter exists' : 'no matter found'}`
              : 'No contact found for that number',
          }))
          break
        }

        case 'ensure_matter': {
          // One button for the copilot: look up by phone and optional name,
          // create the contact if missing, and create a matter if the contact
          // has none. Existing matters are left alone and reported back.
          await ensureLoggedIn()
          broadcast({
            type: 'status',
            status: 'checking_contact',
            message: `Checking Lawmatics for ${msg.phone || msg.name}...`,
          })
          const result = await lm.ensureMatter({
            phone: msg.phone,
            name: msg.name,
            testMode: msg.testMode ?? TEST_MODE,
            caseTitle: msg.caseTitle,
            leadAttorney: LEAD_ATTORNEY,
            contact: msg.contact || {
              firstName: msg.firstName,
              lastName: msg.lastName,
              email: msg.email,
              company: msg.company,
            },
          })

          ws.send(JSON.stringify({
            type: 'contact_check_result',
            ...(result.check || {}),
            phone: msg.phone,
            name: msg.name,
            message: result.existing
              ? `Contact found; matter already exists (${result.check?.matterTitle || result.check?.matterId || 'existing'})`
              : 'Contact found or created; no matter existed',
          }))

          if (result.created) {
            const state = lm.getState()
            ws.send(JSON.stringify({
              type: 'matter_result',
              created: true,
              caseTitle: result.title,
              matterId: result.matterId,
              testCounter: state.testCounter,
              message: result.unconfirmed?.length
                ? `Matter created: ${result.title} — set ${result.unconfirmed.join(', ')} in Lawmatics`
                : `Matter created: ${result.title}`,
            }))
          }
          broadcast({
            type: 'status',
            status: result.created ? 'matter_created' : 'contact_found',
            message: result.created
              ? `Matter created: ${result.title}`
              : 'Matter already exists — not creating another',
          })
          break
        }

        case 'create_contact': {
          await ensureLoggedIn()
          const contactDetails = {
            firstName: msg.firstName || '',
            lastName: msg.lastName || '',
            company: msg.company || '',
            email: msg.email || '',
            phone: msg.phone || '',
          }
          if (msg.address || msg.city || msg.state || msg.zip) {
            contactDetails.address = {
              street: msg.address || '',
              city: msg.city || '',
              state: msg.state || '',
              zip: msg.zip || '',
            }
          }
          const result = await lm.createContact(contactDetails)
          ws.send(JSON.stringify({
            type: 'contact_result',
            created: result.created,
            message: `Contact created: ${contactDetails.firstName} ${contactDetails.lastName}`,
          }))
          break
        }

        case 'create_matter': {
          await ensureLoggedIn()
          const result = await lm.createMatter({
            caseTitle: msg.caseTitle,
            testMode: msg.testMode ?? TEST_MODE,
            leadAttorney: LEAD_ATTORNEY,
            associatedContact: msg.associatedContact,
          })
          const state = lm.getState()
          ws.send(JSON.stringify({
            type: 'matter_result',
            created: result.created,
            caseTitle: result.title,
            testCounter: state.testCounter,
            message: result.unconfirmed?.length
              ? `Matter created: ${result.title} — set ${result.unconfirmed.join(', ')} in Lawmatics`
              : `Matter created: ${result.title}`,
          }))
          break
        }

        case 'open_intake_form': {
          if (!lm.matterOpen) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'No matter open — create a matter first.',
            }))
            break
          }
          const result = await lm.openIntakeForm()
          ws.send(JSON.stringify({
            type: 'form_result',
            opened: result.opened,
            message: 'Intake form open — Laurel Employment Law Intake Form v2',
          }))
          break
        }

        case 'fill_fields': {
          if (!lm.formOpen) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Intake form not open.',
            }))
            break
          }
          const fields = msg.fields || []
          if (fields.length === 0) break
          const results = await lm.fillIntakeFields(fields)
          const currentState = lm.getState()
          ws.send(JSON.stringify({
            type: 'field_results',
            results,
            syncedFields: currentState.syncedFields,
          }))
          break
        }

        case 'prefill_standards': {
          if (!lm.formOpen) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Intake form not open.',
            }))
            break
          }
          const results = await lm.prefillStandards()
          const currentState = lm.getState()
          ws.send(JSON.stringify({
            type: 'field_results',
            results,
            syncedFields: currentState.syncedFields,
            message: 'Standard fields pre-filled',
          }))
          break
        }

        case 'sync_all': {
          if (!lm.formOpen) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Intake form not open.',
            }))
            break
          }
          const formState = msg.formState || {}
          const results = await lm.syncFormState(formState)
          const currentState = lm.getState()
          ws.send(JSON.stringify({
            type: 'field_results',
            results,
            syncedFields: currentState.syncedFields,
            message: `Synced ${results.filter(r => r.filled).length} fields`,
          }))
          break
        }

        case 'send_retainer': {
          if (!lm.matterOpen) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'No matter open.',
            }))
            break
          }
          const attorney = msg.attorney || LEAD_ATTORNEY
          const template = msg.template || 'Laurel Retainer Agreement v13'
          const result = await lm.sendRetainer(attorney, template)
          ws.send(JSON.stringify({
            type: 'retainer_result',
            sent: result.sent,
            attorney: result.attorney,
            template: result.template,
            message: result.sent
              ? `Retainer sent — ${template} | ${attorney}`
              : result.reason || 'Failed to send retainer',
          }))
          break
        }

        case 'submit_form': {
          if (!lm.formOpen) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Intake form not open.',
            }))
            break
          }
          const result = await lm.submitForm()
          ws.send(JSON.stringify({
            type: 'submit_result',
            submitted: result.submitted,
            message: result.submitted
              ? 'Intake form submitted'
              : result.reason || 'Failed to submit',
          }))
          break
        }

        case 'full_workflow': {
          await ensureLoggedIn()

          const phone = msg.phone
          const formState = msg.formState || {}
          const testMode = msg.testMode ?? TEST_MODE

          // Step 1: Search contact
          broadcast({ type: 'status', status: 'searching', message: `Searching for ${phone}...` })
          const searchResult = await lm.searchContact(phone)
          ws.send(JSON.stringify({
            type: 'search_result',
            found: searchResult.found,
            phone,
          }))

          // Step 2: Create contact if not found
          if (!searchResult.found) {
            broadcast({ type: 'status', status: 'creating_contact', message: 'Creating contact...' })
            await lm.createContact({
              firstName: msg.firstName || formState.firstName || '',
              lastName: msg.lastName || formState.lastName || '',
              company: msg.company || formState.employerName || '',
              email: msg.email || formState.email || '',
              phone,
            })
          }

          // Step 3: Create matter
          broadcast({ type: 'status', status: 'creating_matter', message: 'Creating matter...' })
          const nameForTitle = [
            msg.firstName || formState.firstName,
            msg.lastName || formState.lastName,
          ]
            .filter(Boolean)
            .join(' ')
          const matterResult = await lm.createMatter({
            testMode,
            caseTitle: !testMode && nameForTitle ? nameForTitle : undefined,
            leadAttorney: LEAD_ATTORNEY,
          })
          const matterState = lm.getState()
          ws.send(JSON.stringify({
            type: 'matter_result',
            created: matterResult.created,
            caseTitle: matterResult.title,
            testCounter: matterState.testCounter,
            message: matterResult.unconfirmed?.length
              ? `Matter created: ${matterResult.title} — set ${matterResult.unconfirmed.join(', ')} in Lawmatics`
              : `Matter created: ${matterResult.title}`,
          }))

          // Step 4: Open intake form
          broadcast({ type: 'status', status: 'opening_form', message: 'Opening intake form...' })
          await lm.openIntakeForm()
          ws.send(JSON.stringify({
            type: 'form_result',
            opened: true,
            message: 'Intake form open',
          }))

          // Step 5: Pre-fill standards
          broadcast({ type: 'status', status: 'syncing', message: 'Setting standard values...' })
          await lm.prefillStandards()

          // Step 6: Sync existing form state
          const fields = mapFormStateToFields(formState)
          if (fields.length > 0) {
            broadcast({ type: 'status', status: 'syncing', message: `Syncing ${fields.length} fields...` })
            await lm.syncFormState(formState)
          }

          const finalState = lm.getState()
          ws.send(JSON.stringify({
            type: 'field_results',
            syncedFields: finalState.syncedFields,
            message: `Workflow complete — ${finalState.syncedFields.length} fields synced`,
          }))
          broadcast({ type: 'status', status: 'form_open', message: 'Ready — intake form open' })
          break
        }

        case 'save_form': {
          if (!lm.formOpen) {
            ws.send(JSON.stringify({ type: 'error', message: 'Intake form not open.' }))
            break
          }
          const result = await lm.saveForm()
          ws.send(JSON.stringify({
            type: 'save_result',
            saved: result.saved,
            message: result.saved ? 'Intake form saved' : (result.reason || 'Failed to save'),
          }))
          break
        }

        case 'send_to_lawyers': {
          if (!lm.formOpen) {
            ws.send(JSON.stringify({ type: 'error', message: 'Intake form not open.' }))
            break
          }
          const result = await lm.sendToLawyers(
            msg.transcript || '',
            msg.fieldLabel || 'Eve agent ran transcript output',
          )
          ws.send(JSON.stringify({
            type: 'send_to_lawyers_result',
            sent: result.sent,
            filled: result.filled,
            saved: result.saved,
            message: result.sent
              ? 'Intake form sent to the lawyers'
              : (result.reason || 'Failed to send to lawyers'),
          }))
          break
        }

        case 'get_status': {
          const state = lm.getState()
          ws.send(JSON.stringify({
            type: 'status',
            ...state,
            status: state.loggedIn
              ? state.formOpen ? 'form_open'
                : state.matterOpen ? 'matter_created'
                : 'logged_in'
              : 'connected',
          }))
          break
        }

        case 'close': {
          await lm.close()
          ws.send(JSON.stringify({
            type: 'status',
            status: 'disconnected',
            message: 'Browser closed',
          }))
          break
        }

        default:
          ws.send(JSON.stringify({ type: 'error', message: `Unknown command: ${msg.type}` }))
      }
    } catch (err) {
      console.error(`[ws] Error handling ${msg.type}:`, err.message)
      ws.send(JSON.stringify({
        type: 'error',
        message: err.message,
        action: msg.type,
      }))
    }
  })

  ws.on('close', () => {
    console.log('[ws] Client disconnected')
    if (currentClient === ws) currentClient = null
  })
})

process.on('SIGINT', async () => {
  console.log('\nShutting down...')
  await lm.close()
  wss.close()
  process.exit(0)
})

process.on('SIGTERM', async () => {
  await lm.close()
  wss.close()
  process.exit(0)
})
