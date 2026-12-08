# Unused i18n keys report (2026-12-08)

Method: flattened the English catalog (800 keys at the time of the run) and searched
`apps/web/{app,components,lib}`, `packages` and `scripts` (ts/tsx/mjs) for each full
dotted key (`audit.page.results`) and for the key without its file prefix (`page.results`,
to catch property access like `copy.signup.terms`). A key with neither string anywhere
is listed here as a candidate.

HEURISTIC, manual review required before any removal: keys used through dynamic
string building such as t(`x.${y}`), through mocks, or only in email templates or tests may
show up here by mistake. NO key was removed (zero-delete rule: removals need the
owner naming the exact item). X16 acceptance asks for this report.

Total keys: 800. Referenced: 379. Candidate unused: 421.

## settings (80)

- settings.appearance.density
- settings.appearance.motion
- settings.appearance.motion.system
- settings.appearance.theme
- settings.appearance.title
- settings.archived.empty
- settings.archived.title
- settings.density.comfortable
- settings.density.compact
- settings.language.calendar
- settings.language.calendar.gregorian
- settings.language.calendar.hijri
- settings.language.dateFormat
- settings.language.numerals.arabic
- settings.language.numerals.latin
- settings.language.preview
- settings.language.timeZone
- settings.language.title
- settings.language.weekStart
- settings.language.weekStart.monday
- settings.language.weekStart.saturday
- settings.language.weekStart.sunday
- settings.mfa.confirmCode
- settings.mfa.disable
- settings.mfa.disable.blocked
- settings.mfa.enable
- settings.mfa.enabled
- settings.mfa.manualKey
- settings.mfa.recovery
- settings.mfa.recovery.download
- settings.mfa.recovery.regenerate
- settings.mfa.recovery.regenerate.confirm
- settings.mfa.required
- settings.mfa.scanQr
- settings.mfa.status.off
- settings.mfa.status.on
- settings.motion.reduce
- settings.notifications.productNews
- settings.notifications.securityLocked
- settings.notifications.title
- settings.notifications.weeklyDigest
- settings.passkeys.add
- settings.passkeys.added
- settings.passkeys.empty
- settings.passkeys.lastUsed
- settings.passkeys.name
- settings.passkeys.remove
- settings.passkeys.title
- settings.password.change
- settings.password.changed
- settings.password.current
- settings.password.new
- settings.password.title
- settings.privacy.cookies
- settings.privacy.delete
- settings.privacy.delete.body
- settings.privacy.delete.ownsWorkspaces
- settings.privacy.delete.requested
- settings.privacy.export.started
- settings.profile.avatar
- settings.profile.avatar.change
- settings.profile.avatar.tooLarge
- settings.profile.emailChange
- settings.profile.timeZone
- settings.sessions.lastActive
- settings.sessions.location
- settings.sessions.locationNote
- settings.sessions.revokeAll
- settings.sessions.revokeAll.confirm
- settings.sessions.revoked
- settings.theme.dark
- settings.theme.light
- settings.theme.system
- settings.unsaved
- settings.workspace.archive
- settings.workspace.archive.confirm
- settings.workspace.reportLanguage
- settings.workspace.slug.taken
- settings.workspace.transfer
- settings.workspace.transfer.confirm

## audit (77)

- audit.area.aeo
- audit.area.geo
- audit.area.seo
- audit.area.trust
- audit.area.voice
- audit.finding.aeo_definition_not_first
- audit.finding.aeo_no_question_headings
- audit.finding.aeo_question_no_answer
- audit.finding.ai_crawler_blocked
- audit.finding.canonical_host_redirect
- audit.finding.canonical_invalid
- audit.finding.canonical_missing
- audit.finding.canonical_multiple
- audit.finding.canonical_other_origin
- audit.finding.chunk_no_subheadings
- audit.finding.crawl_rate_limited
- audit.finding.crawl_time_limit
- audit.finding.description_empty
- audit.finding.description_missing
- audit.finding.description_multiple
- audit.finding.eeat_date_mismatch
- audit.finding.eeat_no_about_link
- audit.finding.eeat_no_author
- audit.finding.eeat_no_contact_link
- audit.finding.eeat_no_date
- audit.finding.eeat_no_modified_date
- audit.finding.eeat_no_policy_link
- audit.finding.eeat_not_https
- audit.finding.h1_missing
- audit.finding.h1_multiple
- audit.finding.heading_skip
- audit.finding.hreflang_duplicate
- audit.finding.hreflang_invalid
- audit.finding.hreflang_no_self
- audit.finding.hreflang_no_x_default
- audit.finding.html_lang_missing
- audit.finding.html_too_large
- audit.finding.jsonld_faq_not_visible
- audit.finding.jsonld_invalid
- audit.finding.jsonld_missing_property
- audit.finding.jsonld_no_type
- audit.finding.jsonld_org_no_id
- audit.finding.jsonld_org_no_sameas
- audit.finding.noindex
- audit.finding.nojs_no_content
- audit.finding.redirect_other_origin
- audit.finding.robots_unreachable
- audit.finding.sitemap_missing
- audit.finding.sitemap_unreachable
- audit.finding.sitemap_url_not_crawlable
- audit.finding.start_disallowed
- audit.finding.title_empty
- audit.finding.title_multiple
- audit.finding.viewport_missing
- audit.finding.voice_local_missing_property
- audit.finding.voice_no_speakable
- audit.page.error.active_run_exists
- audit.page.error.forbidden
- audit.page.error.generic
- audit.page.error.invalid
- audit.page.error.rate_limited
- audit.page.error.site_not_verified
- audit.page.failure.bad_domain
- audit.page.failure.rate_limited
- audit.page.failure.runner_error
- audit.page.failure.site_not_verified
- audit.page.failure.start_disallowed
- audit.page.failure.time_limit
- audit.page.notice.cancelFinished
- audit.page.notice.cancelRequested
- audit.page.notice.existing
- audit.page.notice.started
- audit.page.status.canceled
- audit.page.status.completed
- audit.page.status.failed
- audit.page.status.queued
- audit.page.status.running

## auth (35)

- auth.login.error.unverified
- auth.login.forgot
- auth.login.newHere
- auth.login.withEmail
- auth.logout.done
- auth.mfa.recovery.error
- auth.mfa.recovery.label
- auth.mfa.recovery.remaining
- auth.mfa.submit
- auth.mfa.trustDevice
- auth.mfa.usePasskey
- auth.mfa.useRecovery
- auth.passkey.error.cancelled
- auth.passkey.error.unsupported
- auth.passkey.prompt
- auth.passkey.signIn
- auth.password.breached
- auth.password.strength.fair
- auth.password.strength.good
- auth.password.strength.strong
- auth.password.strength.weak
- auth.reauth.body
- auth.reauth.title
- auth.reset.signOutOthers
- auth.session.expiredRedirect
- auth.signup.haveAccount
- auth.signup.marketingOptIn
- auth.signup.subtitle
- auth.verify.changeEmail
- auth.verify.expired
- auth.verify.openGmail
- auth.verify.openOutlook
- auth.verify.resend
- auth.verify.resendIn
- auth.verify.sentTo

## sites (28)

- sites.addDialog.market
- sites.addDialog.name
- sites.addDialog.title
- sites.archive.confirm
- sites.archive.undo
- sites.column.added
- sites.column.market
- sites.column.site
- sites.column.status
- sites.error.forbidden
- sites.status.pending
- sites.verify.failure.bad_domain
- sites.verify.failure.bad_status
- sites.verify.failure.expired
- sites.verify.failure.fetch_blocked
- sites.verify.failure.fetch_failed
- sites.verify.failure.mismatch
- sites.verify.failure.not_found
- sites.verify.failure.page_too_large
- sites.verify.failure.redirect_off_domain
- sites.verify.lastResult
- sites.verify.method.dns_txt
- sites.verify.method.html_file
- sites.verify.method.meta_tag
- sites.verify.result.domain_already_verified
- sites.verify.result.expired
- sites.verify.result.failed
- sites.verify.result.verified

## onboarding (18)

- onboarding.audience.clients
- onboarding.audience.label
- onboarding.audience.own
- onboarding.done.cta
- onboarding.done.title
- onboarding.market.label
- onboarding.security.body
- onboarding.security.later
- onboarding.security.laterNote
- onboarding.security.passkey
- onboarding.security.title
- onboarding.security.totp
- onboarding.site.skip
- onboarding.site.title
- onboarding.site.urlLabel
- onboarding.step.account
- onboarding.step.security
- onboarding.step.site

## legal (17)

- legal.privacy.section.collect
- legal.privacy.section.contact
- legal.privacy.section.processors
- legal.privacy.section.retention
- legal.privacy.section.rights
- legal.privacy.section.storage
- legal.privacy.section.why
- legal.terms.section.acceptableUse
- legal.terms.section.accounts
- legal.terms.section.changes
- legal.terms.section.credits
- legal.terms.section.ip
- legal.terms.section.law
- legal.terms.section.liability
- legal.terms.section.service
- legal.terms.section.termination
- legal.terms.title

## system (17)

- system.403.body
- system.403.title
- system.404.body
- system.404.title
- system.429.body
- system.429.title
- system.500.body
- system.500.title
- system.goToday
- system.maintenance.banner
- system.maintenance.body
- system.maintenance.title
- system.offline.body
- system.offline.title
- system.planLimit.body
- system.planLimit.title
- system.statusPage

## errors (16)

- errors.auth.mfaRequired
- errors.auth.tokenExpired
- errors.form.summary
- errors.payloadTooLarge
- errors.serviceUnavailable
- errors.sessionExpired
- errors.unsavedChanges
- errors.unsupportedFile
- errors.validation.domainPrivate
- errors.validation.max
- errors.validation.min
- errors.validation.number
- errors.validation.passwordsMatch
- errors.validation.pattern
- errors.validation.tooLong
- errors.validation.url

## crawler (14)

- crawler.block.body
- crawler.block.title
- crawler.fetches.body
- crawler.fetches.title
- crawler.notDo.body
- crawler.notDo.title
- crawler.purpose.body
- crawler.purpose.title
- crawler.rate.body
- crawler.rate.title
- crawler.robots.body
- crawler.robots.title
- crawler.scope.body
- crawler.scope.title

## credits (11)

- credits.activity.added
- credits.activity.change
- credits.activity.date
- credits.activity.description
- credits.activity.empty
- credits.activity.used
- credits.costPreview
- credits.meter.usedThisMonth
- credits.meter.view
- credits.notEnough
- credits.whatTheyBuy

## members (11)

- members.error.forbidden
- members.invite.alreadyMember
- members.invite.emails
- members.invite.invalidEmail
- members.invite.message
- members.invite.role
- members.invite.sent
- members.remove.confirm
- members.role.changed
- members.status.active
- members.status.invited

## a11y (10)

- a11y.closeDialog
- a11y.countdown.done
- a11y.countdown.started
- a11y.openMenu
- a11y.page
- a11y.passwordRules
- a11y.required
- a11y.sortAscending
- a11y.sortDescending
- a11y.step

## today (10)

- today.checklist.mfa
- today.checklist.preferences
- today.greeting.evening
- today.greeting.morning
- today.nba.addSite
- today.nba.invite
- today.nba.mfa
- today.roadmap.title
- today.sky.title
- today.team.count

## common (9)

- common.appName
- common.comingSoon
- common.hidePassword
- common.lastUpdated
- common.learnMore
- common.notAvailable
- common.referenceId
- common.saving
- common.showPassword

## pricing (9)

- pricing.currency.label
- pricing.currency.note
- pricing.groups.eg
- pricing.groups.eu
- pricing.groups.sa
- pricing.groups.us
- pricing.plans.agency
- pricing.plans.basic
- pricing.plans.pro

## email (7)

- email.accountDeletion.body
- email.accountDeletion.subject
- email.dataExport.body
- email.dataExport.subject
- email.mfaChanged.body
- email.mfaChanged.subject
- email.passkeyAdded.subject

## trial (7)

- trial.ended.body
- trial.ended.choosePlan
- trial.ended.talk
- trial.ended.title
- trial.limit.reached
- trial.upgrade.notNow
- trial.upgrade.prompt

## notifications (6)

- notifications.creditsLow
- notifications.inviteAccepted
- notifications.maintenance
- notifications.markAllRead
- notifications.memberRemoved
- notifications.roleChanged

## meta (5)

- meta.freeTrial.description
- meta.freeTrial.title
- meta.home.description
- meta.home.title
- meta.pricing.description

## admin (4)

- admin.jobs.autoRefresh
- admin.jobs.cancel
- admin.jobs.retry
- admin.users.unlock

## help (4)

- help.changelog
- help.feedback
- help.feedback.sent
- help.whatsComing

## roles (4)

- roles.admin.description
- roles.editor.description
- roles.owner.description
- roles.viewer.description

## security (4)

- security.banner.mfaPending
- security.gate.body
- security.gate.cta
- security.gate.title

## command (3)

- command.group.actions
- command.group.navigate
- command.group.settings

## format (3)

- format.list.and
- format.ordinal.rank
- format.relative.justNow

## consent (2)

- consent.banner.body
- consent.essentialOnly

## i18n (2)

- i18n.notAvailable
- i18n.saved

## nav (2)

- nav.profileMenu
- nav.workspaceSwitcher

## tools (2)

- tools.result.trackCta
- tools.urlInput.placeholder

## empty (1)

- empty.aiMentions

## invite (1)

- invite.decline

## site (1)

- site.observationLog

## toast (1)

- toast.languageChanged

## Arabic review handoff

X16 also asks that Arabic strings go to native review. The review package already exists:
`docs/reviews/arabic-review.csv` carries every required field (id, source, key, english,
arabic_now, where_it_appears, verdict (ok / change), corrected_arabic, notes) and
`docs/reviews/arabic-review.md` explains how to fill it. Nothing more is produced here;
the verdicts themselves belong to a native Arabic reviewer.
