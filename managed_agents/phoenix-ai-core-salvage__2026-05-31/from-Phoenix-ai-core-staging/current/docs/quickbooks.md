# QuickBooks Integration

> Migrated from old-phoenix-ai-core-staging-old/.claude-docs/quickbooks.md
> > Migration Date: 2025-12-25
> >
> > ## Status: PARTIALLY DEFERRED
> >
> > ### What Works
> > - Invoice sync logic
> > - - Payment sync logic
> >   - - Bank aggregation
> >    
> >     - ### What's Deferred
> >     - - Key Vault token storage (needs Shane's office phone 2FA)
> >      
> >       - ## Deferred Items
> >      
> >       - ### Token Storage TODO
> >      
> >       - **Files:**
> > - `finance/quickbooks-sync.ts:265`
> > - - `finance/quickbooks.js:116`
> >   - - `quickbooks.js:116` (root duplicate)
> >    
> >     - **Comment Added:**
> >     - ```
> >       // DEFERRED: QuickBooks Key Vault integration pending API access setup
> >       // Contact: Shane - needs to configure during business hours (office phone 2FA)
> >       ```
> >
> > **Why Deferred:**
> > - QuickBooks API requires 2FA via office phone
> > - - Shane needs to configure during business hours
> >   - - Once configured, refresh tokens should be stored in Azure Key Vault
> >    
> >     - ## Invoice Sync
> >    
> >     - **File:** `finance/quickbooks-sync.ts`
> >    
> >     - ### Capabilities
> > - Sync ServiceTitan invoices to QuickBooks
> > - - Create QuickBooks invoices from ST data
> >   - - Map customer accounts
> >     - - Handle payments
> >      
> >       - ### Flow
> >       - ```
> >         ServiceTitan Invoice → QuickBooks Invoice
> >           → Map customer
> >           → Map line items
> >           → Apply payments
> >         ```
> >
> > ## PDF Processing TODO
> >
> > **File:** `finance/invoiceProcessor.js:407`
> >
> > **Comment Added:**
> > ```
> > // DEFERRED: PDF parsing requires Azure Form Recognizer integration
> > // Contact: Shane - needs Azure Cognitive Services setup
> > // TODO: PDF attachment parsing using OCR/AI
> > ```
> >
> > **Why Deferred:**
> > - Requires Azure Form Recognizer service
> > - - External dependency not yet configured
> >  
> >   - ## Key Files
> >  
> >   - | Path | Purpose |
> >   - |------|---------|
> >   - | `/finance/quickbooks-sync.ts` | Main sync logic (932 lines) |
> >   - | `/finance/quickbooks.js` | QuickBooks API wrapper |
> >   - | `/finance/invoiceProcessor.js` | Invoice processing |
> >   - | `/bankAggregator.js` | Bank feed aggregation |
> >   - | `/reconciliation.js` | Account reconciliation |
> >
> >   - ## Future Work
> >
> >   - 1. Configure QuickBooks API access (Shane's task)
> >     2. 2. Store refresh tokens in Azure Key Vault
> >        3. 3. Set up Azure Form Recognizer for PDF parsing
> >           4. 4. Test end-to-end invoice sync
