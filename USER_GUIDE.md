# USER GUIDE

How to use Fleet CMMS day to day: reporting defects, running work orders, planned maintenance, stores, labels, surveys and reports. Written for the people who use the screens. For installing, backing up and upgrading, see [OPERATIONS.md](OPERATIONS.md).

Words in **bold** are the names of menus, buttons and fields exactly as they appear on screen.

---

## 1. Before you start

### What the system is

Fleet CMMS keeps the maintenance records of a fleet: the ships, the equipment fitted in them, the defects found, the work done, planned maintenance, spare parts and stock.

It is made of **installations**. Each one is a copy of the program with its own database:

- The **hub** at headquarters holds the fleet-wide lists (commands, ships, workshops, part catalogue) and passes changes between installations. Each installation numbers its own records, with its installation code in every number (for example `SLN-EQ-HQ-000123` or `SLN-DF-NNC-000045`), so it never has to wait for the hub.
- Each **ship** (and, if needed, each workshop or command) has its own installation. It keeps working with no network at all, including approvals.
- Installations **synchronize** with the hub over the network or by carrying a file on a USB drive. Each one receives only the ships it follows.

The top bar always shows which installation you are on (for example *Installation: Fleet HQ (HQ)*) and the time zone used for all times (*Times shown in Asia/Colombo*).

### A few rules that apply everywhere

- **Nothing is ever deleted.** **Remove** takes a record out of the lists, but it stays in the database and in the audit trail. Most removals ask for a **Reason**.
- **Records that are in use cannot be removed.** A part with stock history, a meter with readings or a work order with work recorded against it is marked **Inactive** or **Closed** instead. The message on screen tells you which.
- **Each record belongs to one installation.** You can change only the records your installation owns. Lists kept at headquarters show *"This list is maintained at headquarters. This installation can read it but not change it."*
- **Times you enter are local time.** Where a form has a **When** field, leave it empty to mean "now". Fill it in only when you are recording something that already happened.
- **Equipment tags never change.** An equipment tag such as `SLN-EQ-00000001` is given when the asset is registered and stays with it for life, even if it moves to another ship.

### Is the data up to date?

Lists and reports show a line about how fresh the data is:

| Message | Meaning |
|---|---|
| *Headquarters data: this installation is the authoritative source.* | You are on the hub. |
| *Data is up to date with headquarters.* | Synchronized recently. |
| *Data may be out of date. Last synchronized …* | Not synchronized for a while (7 days for ships, 2 for others). Synchronize. |
| *This installation has not synchronized with headquarters yet.* | A new installation that has never exchanged data. |
| *… local change(s) waiting to synchronize.* | Changes made here that the hub has not received yet. |

---

## 2. Signing in

1. Open the address your administrator gave you, for example `http://localhost:8080`.
2. Enter your **Username** and **Password** and choose **Sign in**.
3. The **Overview** screen opens.

To change your password, choose **Change password** in the top bar, enter your **Current password** and a **New password**. Choose **Sign out** when you leave the computer.

The menu on the left shows only what your role allows. If you cannot find a screen described here, you do not have the permission for it: ask your administrator.

### Messages in the top bar

- *Offline authority valid until …*: this installation may approve work on its own until that date. After it, it must synchronize with headquarters.
- *Offline authority on this installation has expired.* Routine work continues, but approvals are recorded as **pending confirmation** and administration is blocked until the installation synchronizes.
- *The system clock is behind the last recorded time.* Approvals are blocked until an administrator corrects the computer's clock.

### When someone else changed the record

If two people edit the same record, the second one to save sees *"This record was changed by someone else"*. Choose **Reload latest** to see the other person's version (your edits are lost), or **Save my edits anyway** to save yours over it.

---

## 3. The menu at a glance

| Menu | Screens | Used for |
|---|---|---|
| **Reports** | Fleet status, Overview, Reports, Notifications | The working picture: ships operational or not, at sea, open work, maintenance due, low stock |
| **Organization** | Commands, Ships, Operational status, Sea deployments, Departments, Workshops, External providers, Locations, Fleet | Who and where: the fleet structure, and each ship's status and time at sea |
| **Assets** | Asset register, Positions, Classifications, Legacy mapping | The equipment fitted in each ship |
| **Identity & authority** | Users, Roles, Role assignments, Approval gates, Offline authority, Users per installation, Pending confirmation, Revocations | Who may do what (administrators) |
| **Labels and surveys** | QR labels, Compartment surveys, Survey forms | Sticking QR labels on equipment and checking compartments |
| **Maintenance work** | Defects, Repair cases, Work orders, Advisories, Defect categories | Faults and the work to fix them |
| **Planned maintenance** | Due list, Plans, Meters, Calibration, Task templates | Routine maintenance by date or running hours |
| **Docking** | Docking due, Docking schedule, Docks, Checklist templates, Ship requirements | Dry-docking ships: planning, the docking work list and the underwater survey |
| **Parts and stores** | Stock, Transfers, Parts, Stock locations | Spare parts and stock movements |
| **Synchronization** | Sync status, Installations, Conflicts, Files (USB) | Exchanging data with the hub |
| **Operations** | System health, Backups, Data checks | Looking after the installation |
| **Excel** | Excel import / export | Loading or exporting lists in bulk |

---

## 4. Setting up a new installation (administrators)

Do these once, in this order, before people start entering work. Most of the fleet lists are kept at the hub, so on a ship installation many of these steps are already done.

1. **Organization > Fleet, Commands, Ships**: the fleet structure (hub only).
2. **Organization > Departments, Workshops, External providers**.
3. **Organization > Locations**: decks, compartments and spaces for each ship or workshop.
4. **Assets > Classifications**: the kinds of equipment (for example *Diesel generator*). At the hub, load the standard catalogue once with `npm run classifications -- load-standard`; ships receive it at their next synchronization. Equipment cannot be registered until classifications exist.
5. **Assets > Positions**: each ship's functional tree (system, equipment group, equipment, component).
6. **Assets > Asset register**: the physical equipment, installed into positions.
7. **Parts and stores > Parts** and **Stock locations**, then receive the opening stock.
8. **Planned maintenance > Task templates**, **Meters** and **Plans**.
9. **Identity & authority > Roles**, **Users** and **Role assignments**. Give the Command and NHQ roles the permissions for operational status and deployments (see [section 6](#operational-status)).
10. **Maintenance work > Defect categories**: check the list (a new hub already has the standard one).

Steps 3, 6, 7 and the users in step 9 can be done in bulk from a spreadsheet: see [section 13](#13-excel-import-and-export).

---

## 5. Reports

### Fleet status

The picture of the whole fleet at a glance. Choose a **Command** to see only its ships, and a **Period** (last 30, 90, 180 or 365 days).

- **Counts**: how many ships are **Operational** (green), **Semi-operational** (amber) and **Non-operational** (red), how many are **At sea (deployed)** (light blue) with the days spent at sea, and **Fleet availability**: the share of ship-days that were operational.
- **Ship status now**: each ship's status, since when, the reason and who set it, the OPDEF reference if there is one, whether it is at sea, and its open defects per category: **Electrical** (green), **Marine Engineering** (maroon), **Weapon** (light grey).
- **Open defects by category**: the same totals for the fleet, and how many were reported while ships were deployed.
- **Recent status changes**: the last changes, newest first.
- **Status and sea deployment**: for each ship a bar of its status over the period and, under it, its deployments. Point at a part of a bar to see the dates and the reason. Grey means no status was recorded then.

### Overview

The first screen after signing in. It counts what needs attention:

- **Open work orders**, **Past requested date** and **Urgent**
- **Waiting for a decision**: work orders and approvals that need someone to decide
- **Maintenance overdue** and **Maintenance due soon**
- **Stock below minimum**
- **Recurring faults**: the same equipment failing again and again
- **Sync conflicts** and **Installations out of date**

Below the counts, **Open work by ship** shows the open, past-date and high-or-urgent work orders for each ship. *Data as of …* tells you when the figures were worked out.

### Reports

Choose a report, set the filters (**Ship**, **Command**, **Category**, **Subcategory**, **From** and **To** dates, **Older than (days)**, **Type**, **Priority**, **Source**) and read the result. Reports with dates cover the last 90 days unless you choose dates. **Download CSV** saves it for Excel.

| Report | Shows |
|---|---|
| **Operational status history** | Every operational, semi-operational and non-operational period of each ship in the period |
| **Operational availability summary** | For each ship: days operational, semi-operational, non-operational and not recorded, the percentages, and days at sea |
| **Sea deployments** | Each deployment in the period, its length, and which ships are at sea now |
| **Defects by category** | Defects reported in the period by ship, category and subcategory: still open, by severity, and reported while deployed |
| **Maintenance backlog** | Open work orders, oldest first (filter by **Category** too) |
| **Pending reviews and confirmations** | Work and approvals waiting for a decision |
| **Planned maintenance and calibration due** | Plans and calibrations that are due or overdue |
| **Stock below minimum** | Parts whose available stock is under the minimum |
| **Recurring faults** | Equipment with repeated defects |
| **Synchronization health** | When each installation last synchronized |

### Notifications

Warnings raised by the system, for example overdue maintenance or low stock. **Check now** looks again straight away. **Acknowledge** marks one as seen. A notification is **Cleared** by itself once the problem is put right.

---

## 6. Organization

These lists describe the fleet. Each screen has a **New …** button, and **Edit** and **Remove** on every row.

- **Fleet**, **Commands**: the top of the structure.
- **Ships**: each ship's **Code**, **Name**, **Pennant / hull no.**, **Class**, **Type** and **Status** (*Active*, *Inactive*, *Laid up*, *Decommissioned*). Tick **Has its own installation (works offline)** for a ship that will run its own copy.
- **Departments**: one fleet-wide list of departments (for example *Electrical Engineering*), used on every ship. To give someone authority in one ship's department, assign their role with that ship as the scope (see [section 15](#15-identity--authority-administrators)).
- **Workshops**: **Kind** is *Onboard* (belongs to a ship), *Command* (belongs to a command) or *Specialist* (supports ships of any command).
- **External providers**: outside repair firms, with contact details.

Codes may use letters, digits and `- _ .`, and are stored in capitals.

### Moving a ship to another command

On **Ships**, choose **Assign command…** on the ship's row. Pick the new **Command** and the **Effective from** time. The old attachment ends at that moment and the new one begins. The ship's records stay with the ship; only the attachment changes. **Command history** lists every attachment, and **Correct** fixes a wrong entry.

### Operational status

**Organization > Operational status** lists every ship with its status now: **Operational**, **Semi-operational** or **Non-operational** (or *Not recorded*), since when, the reason, the OPDEF reference and whether the ship is at sea.

To change a ship's status (Command authority or NHQ):

1. Choose **Change status** on the ship's row.
2. Choose the **Status** and the time it takes effect (**From**; it may be a planned date up to 120 days ahead).
3. Give the **Reason** (required unless operational), **Set by** (for example the Command or NHQ) and, if used, the **OPDEF reference** and **OPDEF category**.
4. **Record**. The status lasts until the next change.

**Status history** lists the periods. An entry made by mistake is not deleted: **Withdraw** it with a reason and it is listed under *Withdrawn entries*.

Who may change a status is set by roles: the permission `org.ship_status.record` (and `org.ship_status.void` to withdraw). Give it to the Command role with the command as scope (it then covers that command's ships) and to the NHQ role with the fleet as scope. Until the system is fully in use it may be given to anyone, including ship staff.

### Sea deployments

**Organization > Sea deployments** lists deployments, newest first; **At sea now** shows only the ships at sea.

- **New deployment**: the **Ship**, the **Deployment / operation**, the **Area** and when it **Sailed**. Leave **Returned** empty while the ship is at sea.
- **Returned**: records the return when the ship comes back.
- A deployment can be changed only at the installation where it was entered (the hub, or the ship). Two deployments of one ship cannot overlap.

### Locations

Choose a ship or workshop on the left to see its locations as a tree. **New location** adds one at the top; **Add inside** adds one inside the selected location. **Kind** can be *Deck*, *Compartment*, *Space*, *Room*, *Tank*, *Area*, *Yard* or *Other*.

A ship installation can change only its own ship's locations; other ships' locations are read-only.

**Download (Excel)** saves the locations of the chosen ship (or of every site, when a workshop or nothing is chosen) as an Excel file. **Upload from Excel…** opens the Excel screen on the locations sheet to add or change many locations at once: see [section 13](#13-excel-import-and-export).

---

## 7. Assets

### Positions: the ship's functional tree

A **position** is a slot in the ship's systems that a piece of equipment fills, for example *Electric plant > Main generating set No. 1 > Alternator*. It says **what job** the equipment does and in **which system**. It does not say where the equipment physically sits: that is its **location** (see below). When an item is replaced, the position stays and a different asset is installed in it, so maintenance and history attached to the position carry on.

Choose a ship to see its tree. **New position** adds a top-level entry and **Add child** adds one below. Following the SWBS groups keeps positions consistent with the classifications, for example position `324.1` *Main switchboard* with classification `SWBS-324-MSB`.

Each position has a **Level** (*System*, *Equipment group*, *Equipment* or *Component*) and an optional **Position tag**, the number shown on the ship's drawings (for example `2.1.3`).

**Responsibility** on a position records who looks after it (a department, workshop and so on) and from when. Use **Hand over** to pass it to someone else; the history is kept.

### Asset register: the physical equipment

An **asset** is a real item with a serial number. The position is where it goes; the asset is what is in it. When an item is replaced, the position stays and a different asset is installed.

**To register an asset:**

1. Choose **Register asset**.
2. Fill in **Name**, **Classification**, **Serial number**, **Manufacturer**, **Model** and **Home ship**. **Classification** is required: choose the active equipment class from the standard catalogue.
3. Optionally choose a **Position** to install it straight away.
4. Save. The system gives it the next equipment **Tag**, for example `SLN-EQ-00000001`.

Use the search box (tag, name, serial) and the ship, status and location filters to find assets. Open an asset to see its **Movement history** and record a movement:

| Movement | Use it when |
|---|---|
| **Install** | The asset is fitted into a position |
| **Remove** | It is taken out of its position |
| **Transfer custody** | Someone else now holds it (a ship, department, workshop or external provider) |
| **Change status** | It becomes *In service*, *In store*, *Under repair*, *Out of service* or *Condemned* |
| **Move to another location** | It is physically moved, for example from the engine room to the electrical store. Status and position stay the same. |
| **Void** | A movement was entered by mistake (a reason is required) |

**Where is an item physically?** Each asset has four separate facts, all shown when you open it:

| Question | Field | Changed by |
|---|---|---|
| What job does it do in which system? | **Position** | Install, Remove |
| Where is it physically? | **Location** (deck, compartment or store, from *Organization > Locations*) | Any movement that gives a location, or **Move to another location** |
| Who holds it? | **Held by** | Transfer custody |
| What state is it in? | **Asset status** | Change status |

To see everything in one compartment or store, choose it in the **All locations** filter. A location is kept until a later movement gives a new one, so record the location whenever an item is installed, removed, transferred or moved. The location list comes from *Organization > Locations*: add the ship's decks and compartments there first.

An asset must be removed before another one can be installed in the same position. Movements must be entered in time order; to fix an old one, void the later movements first.

Equipment tags carry the code of the installation that registered the equipment, for example `SLN-EQ-NNC-000123`. The tag never changes, even when the equipment moves to another ship or base.

**Download (Excel)** saves the asset register as an Excel file: every item's tag, name, serial number, maker, model, classification, ship, **position tag**, **location code** and **status**. If a ship is chosen in the ship filter, only that ship's equipment is included.

**Upload from Excel…** registers many items at once (see [section 13](#13-excel-import-and-export)). For new equipment, give the **Ship code** and, if you know them, the **Position tag** it is installed in, the **Location code** of the compartment or store it is in, and its **Status**; the item is registered and installed in one step. Leave the **Equipment tag** empty: tags are given by the system. To correct names, serial numbers or other details of registered equipment, download the register, edit it and upload it again. Position, location and status of registered equipment are not changed by upload: record a movement on the asset instead, so the history stays complete.

### Classifications

The kinds of equipment, optionally inside a **Parent class**. The parent cannot be changed later. Advisories (see [section 9](#9-maintenance-work)) are attached to classifications.

The fleet uses a standard list based on the Ship Work Breakdown Structure (SWBS); the full list is in [SWBS_REFERENCE.md](SWBS_REFERENCE.md). Codes such as `SWBS-324-MSB` (*Main switchboard*) are equipment classes, and codes such as `CMP-EL-ACB` (*Air circuit breaker*) are component classes. Choose the most specific class that fits. Classes marked *Navy extension* in the description cover modern equipment, for example lithium-ion energy storage or DC switchboards.

An *inactive* class is an old code that has been replaced by a standard class. Records that still use it remain valid, but use the standard class for new records.

### Legacy mapping

Hub only. Each row says which standard class replaces an old code: **Exact** or **Standard is broader** moves the equipment automatically; **Legacy is split** means a person chooses for each item. The administrator runs the move ship by ship; see CLASSIFICATION_MERGE.md. When you import equipment from Excel, mapped old codes are translated to the standard class.

---

## 8. Labels and surveys

### QR labels

Each label carries a QR code with its label number. You stick it on the equipment so it can be scanned later.

1. **Issue labels**: say **How many** (up to 200 at a time) and, optionally, which **Ship**. They are *Reserved* until used.
2. Tick the labels you want and choose **Print … selected**. Check the preview, then print at 100% scale on A4 label sheets.
3. Stick a label on the equipment, then choose **Assign** on that label and give the asset's **Equipment tag**. The label becomes *Assigned*.

**Void** a label that is damaged or lost (a reason is required). A voided label number is never reused.

### Survey forms

A survey form is the list of questions asked about each item found during a survey. Enter one question per line as `key | question | type`, where the type is `yesno`, `text` or `number`. For example:

```
oil_level | Is the oil level correct? | yesno
hours | Running hours shown | number
```

### Compartment surveys

A walk through a compartment, recording every item found.

1. **Start survey**: choose the **Compartment** and the **Survey form**.
2. For each item:
   - **Add scanned item**: scan its QR label or type its label number or equipment tag, then record the **Observed condition** and answer the questions.
   - **Add unregistered item**: for equipment that has no tag yet, describe it (manufacturer, model, serial number).
3. Later, choose **Register as asset** on an unregistered item to add it to the asset register. You can pick a reserved **Label to stick on it**.
4. **Close survey** when done. A closed survey cannot be changed.

The survey header shows how many items were scanned, are pending and have been registered.

---

## 9. Maintenance work

Work usually flows like this:

**Defect** → **Repair case** → one or more **Work orders** → job cards, labour, findings and tests → **approval** → **repair accepted** → **closed**

You can also raise a work order directly, without a defect or repair case.

### Defects

Anyone who finds a fault reports it here.

1. Choose **Report defect**.
2. Enter a **Title** and **Description** and choose the **Severity** (*Minor*, *Major*, *Critical*).
3. Choose the **Ship**, or give the **Equipment tag** instead (the ship is then taken from the equipment).
4. Choose the **Category** (*Electrical*, *Marine Engineering*, *Weapon*) and, if you can, the **Subcategory** (for example *Hull and structure* under Marine Engineering). With an equipment tag you may leave the category empty: it is taken from the department responsible for the equipment.
5. Save. The defect gets a number and its status is *Open*.

The list can be filtered by **Category** and **Subcategory**; each defect shows its category in colour (Electrical green, Marine Engineering maroon, Weapon light grey). **Category** on a row changes it, also after the defect became a repair case.

Then, on the defect's row:

- **Make repair case** to start the repair. The defect's status becomes *In a repair case*.
- **Dismiss** if no work is needed (a reason is required).

### Defect categories

**Maintenance work > Defect categories** is the list of main categories and their subcategories. It is kept at headquarters and reaches every ship when it synchronizes. At the hub, **New category** adds one (choose a **Main category** to make it a subcategory), **Colour** sets a main category's colour, and **Suggested for departments** lists the department codes whose equipment gets that category automatically. **Load the standard list** adds any standard category that is missing. Set a category *Inactive* instead of removing it, so old defects keep their name.

**Categorise old defects** gives defects entered before categories existed the category of their equipment's department, after showing how many it can match. The rest stay *Uncategorised* until someone chooses.

### Repair cases

A repair case groups the work orders for one repair. Open a case to see its work orders and to add a **New work order** to it. A case is started, held, resumed, completed, closed and reopened with the buttons at the top of the case. A case with work orders cannot be removed: close it instead.

### Work orders

Choose **New work order** (or add one from a repair case). The form starts filled in from your own details; change anything that is not right:

- **Title** (required) and **Description**
- **Ship**: your ship. You can also give an **Equipment tag** instead; the ship then comes from the equipment
- **Party type** and **Party**: who does the work. It starts as your own **Ship section** (for example *Electrical*) if your user has a section, otherwise your **Ship**. Other choices are *Command*, *Command department*, *Workshop* and *External provider*. Ship sections list only the sections of the chosen ship
- **Requested on**: date and time, now by default
- **Required by (date)**: pick the date the work is needed by from the calendar (optional)
- **Requested by**: you, by default; pick someone else if you are entering it for them
- **Supervisor**: the person who supervises the work (optional for now)
- **Crew / workers**: tick everyone who will carry out the work (optional; more can be added later)
- **Type of work**: *Corrective*, *Preventive*, *Inspection* or *Modification*
- **Priority**: *Low*, *Normal*, *High* or *Urgent*

Inside an open work order, **Edit dates and people** changes the requested date, requester and supervisor, and the **Crew** list has **Add** and **Remove** (removing asks for a reason and keeps the history).

**Ship sections.** Every ship has its own sections: each new ship starts with *Electrical*, *Engineering* and *General*. Add more (for example *Weapons* or *Hull* on a large ship) under **Organization → Ship sections**, on the ship's own installation (it works offline and reaches headquarters at the next sync) or at headquarters. A section can be changed only on the installation where it was added, so the three starting sections are changed at headquarters. Command HQ departments are under **Organization → Command departments** (headquarters only). Set a person's section under **Users** so their work orders start with the right ship and section.

Filter the list by ship, progress and closure, or search by number or title. Open a work order to work on it.

#### The four status lines

A work order's status is shown on four separate lines, because they are decided by different people:

| Line | Values | Who moves it |
|---|---|---|
| **Progress** | *Planned* → *In progress* ⇄ *On hold* → *Work complete* | The people doing the work |
| **Approval** | *No approval needed*, *Review pending*, *Approved*, *Rejected* | The approving authority |
| **Return to service** | *Not assessed*, *Restricted*, *Cleared*, *Withheld* | Whoever accepts the repair |
| **Closure** | *Open*, *Closed*, *Reopened* | The person closing the order |

The screen offers only the buttons that make sense at that moment:

| Button | Available when |
|---|---|
| **Start work** | Progress is *Planned* |
| **Put on hold** / **Work complete** | Progress is *In progress* |
| **Resume** | Progress is *On hold* |
| **Back to rework** / **Accept repair** / **Close** | Progress is *Work complete* |
| **Request review** | No review is pending |
| **Approve or reject** | Approval is *Review pending* |
| **Reopen** | The order is *Closed* |

#### Approvals

Your administrator decides which work needs approval (**Identity & authority > Approval gates**). For a gate set to *Approval required before work*, **Start work** is refused until the order is approved. With *Work may proceed, review pending*, work can start and the approval follows.

1. Choose **Request review**. Approval becomes *Review pending* and the order appears under **Waiting for a decision** on the Overview.
2. The approver opens the order, chooses **Approve or reject** and records the **Decision**. **Remarks** are required when rejecting.

If an approval is rejected, request a new review before starting the work again.

#### Recording the work

Inside an open work order:

- **Job cards**: the individual tasks, each with **Instructions** and a **Checklist** (one step per line). A job card goes *Draft* → **Issue** → **Complete**. Only a draft can be removed; **Void** an issued one instead.
- **Labour**: who worked (**Worker**, **Trade**) and for how many **Minutes**. The total is shown as hours.
- **Findings**: an *Observation*, *Cause*, *Recommendation* or *Additional defect* found during the work.
- **Tests**: the **Test** name, **Result** (*Pass*, *Fail*, *Not applicable*) and **Measured value**.
- **Status history**: every status change, who made it and when.

Leave **When** empty to mean "now". Fill it in when you are entering work done earlier.

#### Accepting the repair and closing

1. When the work is finished, choose **Work complete**.
2. Choose **Accept repair**. Choose **Accept the repair** or **Reject the repair** and set **Return to service**: *Cleared*, or *Restricted* with the **Restrictions** written down.
3. Choose **Close**.

An order cannot be closed until the work is complete and the repair acceptance is recorded. If return to service is *Withheld*, send it **Back to rework** or accept the repair first.

A closed order can be **Reopened** if the fault comes back.

#### Handing work to another party

**Offer to another party** proposes that someone else (another ship, a workshop, an external provider) carries out the work. The order shows *hand-over offered* until the other side chooses **Accept hand-over** or **Decline**. You can **Withdraw offer** while it is waiting. Only one offer can wait at a time.

### Advisories

Technical advice attached to a **Classification**, with a **Severity** of *Information*, *Caution* or *Warning*. The advice is shown on all equipment of that classification.

---

## 10. Planned maintenance

### Task templates

A reusable description of a routine job: **Title**, **Description**, **Checklist** (one step per line), **Estimated minutes** and **Priority**. A template in use by plans cannot be removed: mark it inactive.

### Meters

Running-hour meters and counters on equipment. Choose **New meter**, give the **Equipment tag**, a **Name** (for example *Running hours*), the **Kind** (*Running hours* or *Counter*) and the **Unit**.

- **Record reading**: what the meter shows now. A reading cannot be lower than the previous one.
- **Meter replaced**: when a meter is changed, enter the reading on the new meter. The total carries on from the old one.
- **Readings**: the history.

### Plans

A plan says how often a task is done on a piece of equipment.

1. Choose **New plan**.
2. Give the **Equipment tag**, the **Task template** and a **Title**.
3. Choose the **Basis**:
   - **Calendar**: **Every (days)**, and **Create the work order this many days ahead** (default 7).
   - **Running hours**: the **Meter**, **Every (running hours)**, and **Create the work order this many hours ahead** (default 50). The meter must belong to the same equipment.
4. Save.

**Suspend** pauses a plan (for example while a ship is laid up) and **Resume** restarts it. **Mark done** records that the maintenance was carried out; for a running-hours plan, give the **Hours when done** or leave it empty to use the latest meter total.

### Due list

Everything that is **Overdue**, **Due soon** or **Not yet due**, from plans and calibrations. Choose **Create due work orders** to raise work orders for the items that are due; the list then shows *Work order created*. Those work orders are then handled like any other (see [section 9](#9-maintenance-work)).

### Calibration

**Record calibration** for an instrument: **Result** (*Pass*, *Adjusted*, *Fail*), **Certificate number**, **Calibrated by** and **Next due on**. Calibrations that are coming due appear on the due list.

### Docking

Ships are taken out of the water at intervals for hull, shaft, propeller, rudder and sea-valve work. The **Docking** menu has three screens.

- **Docks** (hub): the docking facilities. Give a **Code**, **Name**, **Kind** (*Graving (dry) dock*, *Floating dock*, *Slipway*, *Ship lift*), the size limits and **Ships at a time** (default 1).
- **Docking schedule**: every docking. Choose **Plan a docking**, pick the **Ship**, the **Dock** (it may be left empty until allotted), a **Reference** such as the docking order number, the **Type** and the **Planned docking** and **Planned undocking** dates. A ship cannot have two dockings planned at the same time. If two ships are planned into the same single-ship dock at overlapping dates, the schedule shows a warning.
- **Docking due**: every ship with its state: *Overdue*, *Due within 90 days*, *No docking recorded*, *In dock*, *Undocked, not closed* or *Not yet due*.

Open a docking from the schedule to work on it:

1. **Docked in** when the ship enters the dock (the dock must be active and not full, and the ship must not be in another dock).
2. **Add work** to build the docking work list: **Category**, **Work**, optionally the **Equipment tag**. **Raise work order** creates a maintenance work order for an item (see [section 9](#9-maintenance-work)); edit an item to set it *In progress*, *Done*, *Deferred* or *Cancelled*.
3. **Record a finding** for the underwater survey: **Area**, **Condition** (*Good*, *Fair*, *Poor*, *Defective*), **Finding**, **Measurement** and **Action required**.
4. **Undocked** when the ship leaves the dock.
5. **Complete docking** once every work item is done, deferred or cancelled. Give when the next docking is due, as **months** from undocking (default 24) or as a date. The ship's line on **Docking due** then counts down to that date.

A planned docking can be cancelled (with a reason) or, if entered by mistake, removed.

#### Pre-docking requirements

What must be ready before a ship enters the dock (drawings issued, tanks gas-freed, ammunition landed, shore services arranged and so on) is kept as a checklist.

- **Checklist templates** (hub): one template per ship class. Give the **Ship class** exactly as on the ship record (capitals do not matter), or leave it empty for a template that applies to every ship. Choose **Items** and **Add item**: **Category**, **Requirement**, **Responsible**, **Due this many days before docking** (default 7) and **Mandatory**.
- **Ship requirements**: choose a ship and add items that only that ship needs. They are added on top of its class template.

When you **Plan a docking**, its checklist is built from the templates for the ship's class, the every-ship templates and the ship's own items. On the docking page, under **Pre-docking requirements**:

- Each line shows where it came from (*Class template*, *Ship*, *This docking*), who is responsible and the date it is due by. Lines past their date show *Overdue*.
- **Done** (with a reference such as a certificate number), **Not applicable** (with the reason) and **Reopen**.
- **Add requirement** adds a line for this docking only. **Update from templates** adds lines added to the templates since the docking was planned.

The ship cannot be docked in while a **mandatory** line is pending. A user allowed to waive requirements may still dock in by giving a reason; the reason is shown on the docking. The schedule shows how many lines are pending for each docking.

---

## 11. Parts and stores

### Parts and stock locations

- **Parts** is the catalogue: **Part number**, **Name**, **Unit** (each, m, kg, l, set…), **Category**, **Manufacturer** and **Manufacturer part number**.
- **Stock locations** are the stores, lockers and workshops where parts are kept, each belonging to a ship or workshop (or the fleet/hub store).

A part or location with stock history cannot be removed: mark it inactive.

Administrators can also create a ship's store from the command line in the project folder, at the hub or on that ship's own installation. **--ship** takes the ship's code or its exact name, and running the same command again changes nothing:

```bash
npm run store -- create --ship "SLNS Sagara" --code MAIN-STORE --name "SLNS Sagara Main Store"
```

Add `--kind locker` (or *workshop*, *other*) for a locker, and `--compartment <code>` to tie it to a compartment from *Organization > Locations*. `npm run store -- list --ship "SLNS Sagara"` shows the ship's stores.

### Stock

**Stock on hand** shows, for each part and location, the quantity **On hand**, **Reserved** and **Available**, and the **Minimum**. Rows under the minimum are marked *low*; tick **Below minimum only** to see just those.

Every stock change is a transaction that is never edited, so the history always adds up:

| Button | Use it for |
|---|---|
| **Receive stock** | Parts arriving. Give the **Quantity**, optionally **Unit cost** and **Currency** (for example LKR), and a **Reference** such as the purchase order or delivery note. |
| **Issue stock** | Parts taken for use. Give the **Work order number** (for example `SLN-WO-00000001`; it must be open and on the same ship) or, if there is none, what it was **Used for**. |
| **Return stock** | Unused parts coming back. |
| **Adjust stock** | Correcting a count. **Change (+ or −)** adds or removes stock; always say why. |

Quantities can have up to 3 decimal places.

### Transfers

Moving stock from one location to another, for example from the hub store to a ship.

1. **New transfer**: choose **From** and **To**, then add the **Parts** and **Quantity**.
2. **Dispatch**: the stock leaves the source and the transfer is *In transit*.
3. At the destination, **Receive**: the stock arrives and the transfer is *Received*.

**Call back** cancels a transfer in transit and returns the stock to the source (a reason is required).

---

## 12. Synchronization

### Sync status

Shows this installation, what is **Waiting to send**, the **Conflicts to decide** and the **Recent exchanges**. On a ship, choose **Synchronize now** to exchange with the hub; give the **Hub address** the first time, or leave it empty to use the saved one.

After the exchange the screen says what was sent, received, refused and held back. If it warns that *the clock differs from the hub*, have the computer's time corrected.

### Installations (hub)

The list of installations, with their **Status** (*Waiting to join*, *Active*, *Decommissioned*), **Last exchange** and **Ships followed**.

- **Add installation**: give the **Kind**, **Code**, **Name** and the **Ship it serves**. The hub creates a **provisioning package** file. Save it and take it to the new machine; it holds a one-time secret. The person setting up that machine joins with it (see [OPERATIONS.md](OPERATIONS.md), section 4). Delete the file afterwards.
- **Choose ships**: change which ships an installation follows. Adding a ship sends that ship's existing records at the next exchange.
- **Decommission**: the installation can no longer send or receive. Its past changes stay.

### Files (USB): no network link

1. At the hub, **Create a file for an installation** and choose the installation.
2. Carry the file to the ship. On the ship, **Read a file**.
3. On the ship, **Create a file for the hub**, carry it back and **Read a file** at the hub.

Files are signed: a damaged or altered file is refused, and reading the same file twice does nothing. **Emergency: include everything ever written here** is only for when a ship's machine is about to be replaced and its changes must not be lost.

### Conflicts

A conflict means two versions of one record arrived, or a change could not be applied. Open it with **Decide** and choose **Use the incoming version**, **Keep this installation's version** or **Dismiss, nothing to do**, with a reason.

Changes *Sent by a newer version* wait until this installation is upgraded; then choose **Retry held changes**.

---

## 13. Excel import and export

Load locations, assets, parts or users in bulk from a spreadsheet, or export the current data. The **Asset register** and **Locations** screens also have **Download (Excel)** and **Upload from Excel…** buttons that lead here with the right sheet chosen.

For a new ship, load the **locations** first, then the **positions** (on the Positions screen), then the **assets**: the asset sheet refers to position tags and location codes that must already exist.

1. Choose what to import under **Data**.
2. **Download template (Excel)** or **(CSV)**. The **Columns** table explains what to enter in each column and which ones are required.
3. Fill in the template in Excel. To change existing records, start from **Export current data** instead, edit it and upload it.
4. Upload the filled-in file (.xlsx or .csv, up to 5 MB).
5. Check the **preview**. It shows how many rows are **To add**, **To change**, **Unchanged** and **With errors**. **Nothing has been saved yet.** Choose **Rows with errors only** to see the problems, or **Download problem report**.
6. Choose **Save … rows**. If some rows have errors, you can **Save the … valid rows and leave out the … with errors**, or **Discard this preview**, fix the file and upload it again.

**Recent imports** lists earlier uploads and whether they were saved.

---

## 14. Operations

- **System health**: the installation, database size, free disk space, last backup, last verified backup and last data check, with a warning for anything that needs attention.
- **Backups**: a backup is made automatically every 24 hours. **Back up now** makes one by hand. **Verify** checks that a backup can really be restored; do this now and then. Restoring is done from the command line with the application stopped: see [OPERATIONS.md](OPERATIONS.md), section 6.
- **Data checks**: **Run data check** looks for records that point to something missing, overlapping number ranges, negative stock and similar problems. It only reports; it never changes data.

---

## 15. Identity & authority (administrators)

### Users

**New user** adds a person with their **Rank**, **Trade/Branch**, **Off No** (official number, unique), **Name** and **Officer/Sailor**. Then use **Sign-in** on their row to set a **Username** (3 to 32 characters: a–z, 0–9, dot, underscore, hyphen) and **Password**. Changing a password does not affect approvals the person made earlier.

To load the whole nominal list at once, use **Excel > Excel import / export** with **Users (nominal list)** (hub only). The columns are **S/N**, **Rank**, **Trade/Branch**, **Off No**, **Name**, **Officer/Sailor** and **Status**. **Off No** is required: a number that already exists updates that person, a new number adds one (then **Name** is required). **S/N** is just the row number on your list and is not stored. **Officer/Sailor** is *officer* or *sailor*. The upload never creates usernames or passwords; set those with **Sign-in** afterwards.

### Roles and role assignments

- **Roles**: a named set of permissions, for example *Ship engineer* or *Stores keeper*. **Permissions** on a role's row chooses what it may do; *Everything (\*)* gives full access. The built-in **Administrator** role has full access.
- **Role assignments**: give a user a role, for a **Scope**: *Fleet*, *Command*, *Ship*, *Workshop* or *Department*. The **Scope id** is the id of that command, ship, workshop or department; the assignment applies only there. **Valid from** and **Valid until** limit it in time (leave **Valid until** empty for no end date).

### Approval gates

A gate says whether a kind of decision needs approval. **Gate code** names it; for work orders the codes are `wrk.work_order.approve` (approving the work) and `wrk.acceptance.accept` (accepting the repair). **Approval mode** is one of:

- *Approval required before work*
- *Work may proceed, review pending*
- *No approval*

**When the offline lease has expired** says what happens to approvals on an installation that has not synchronized in time: *Allow*, *Allow, pending confirmation* or *Deny*. Leave it empty to record them as pending confirmation.

### Offline authority

A **lease** lets an installation approve work on its own for a number of days (**Lease (days)**) after its last synchronization with the hub. Leave the scope empty to apply it to every installation.

### Users per installation

Which users may sign in at which installation. Only users provisioned to an installation are sent to it.

### Pending confirmation

Approvals made while the offline lease had expired, or by someone whose authority had been withdrawn. Someone with the right authority reviews each one and chooses **Confirm**. The confirmation is recorded as a new approval under their name; the original is never changed.

### Revocations

**Withdraw or restore authority** takes away (or gives back) a user's authority from a given time. Leave **Assignment id** empty to withdraw all of it. Approvals the person decided at or after that time are sent to **Pending confirmation**.

---

## 16. Common messages

| Message | What to do |
|---|---|
| *Please check the entry* | A field is missing or wrong; the form marks which one. |
| *Not permitted* | Your role does not allow this. Ask your administrator. |
| *Changed by someone else* | See [When someone else changed the record](#when-someone-else-changed-the-record). |
| *Held by another installation* | The record belongs to another ship or the hub. Change it there. |
| *All numbers of this kind are used* | This installation has issued all 999,999 numbers of one kind. Ask the administrator to widen that number. |
| *Not allowed right now* | The step does not fit the record's current state, for example closing an order before the work is complete. The message says what to do first. |
| *Related record missing* | Something this record points to has not arrived yet. Synchronize. |
| *Authority expired* | Synchronize with headquarters. |
| *Server unreachable* | The CMMS program is not running or the network is down. Tell whoever looks after the installation. |

---

## 17. Words used

| Word | Meaning |
|---|---|
| **Installation** | One copy of the program with its own database: the hub, a ship, a workshop or a command. |
| **Hub** | The installation at headquarters. Keeps fleet-wide lists and passes changes between ships. |
| **Synchronize** | Exchange changes with the hub, over the network or by file. |
| **Scope** | The command, ship, workshop or department a record or permission belongs to. |
| **Position** | A place in a ship's functional tree where equipment is fitted. |
| **Asset** | A physical item with a serial number, installed in a position. |
| **Equipment tag** | The permanent number of an asset, for example `SLN-EQ-00000001`. |
| **Position tag** | The number of a position on the ship's drawings, for example `2.1.3`. Not the same as the equipment tag. |
| **Defect** | A fault that someone has reported. |
| **Repair case** | The repair of one or more defects, holding the work orders for it. |
| **Work order** | A piece of work to be done, with job cards, labour, findings and tests. |
| **Job card** | One task within a work order. |
| **Return to service** | The decision that repaired equipment may be used again, fully or with restrictions. |
| **Gate** | A decision that may need approval before or after work. |
| **Lease** | How long an installation may approve on its own without synchronizing. |
| **Void** | Cancel an entry made by mistake. It stays in the history, marked as voided. |
