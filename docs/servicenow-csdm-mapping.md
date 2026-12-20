# ServiceNow CSDM to ArchiMate 4 Mapping & Sync Guide

ServiceNow's **Common Service Data Model (CSDM)** is the standard data model framework for organizing CMDB Configuration Items (CIs) and services.

> **The Golden Rule:** An Enterprise Architecture repository is **NOT a replica of the CMDB**.
> Sync **architectural abstractions and authoritative lifecycle/ownership facts** from ServiceNow, and leave ephemeral operational detail (individual VMs, pods, IPs, network interfaces, incident tickets) inside ServiceNow—linked via `servicenow_sys_id`.

---

## 1. Ideal ServiceNow CSDM Table -> ArchiMate 4 Mapping

| CSDM Domain | ServiceNow Table | Ideally Sync? | Maps To (ArchiMate 4 / Plain Language) | Sync Strategy & Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Design** | `cmdb_ci_business_capability` | **Yes** | `Capability` (**Business Capability**) | Sync L0–L2 capability hierarchy if maintained in ServiceNow APM. |
| **Design** | `cmdb_ci_business_app` | **Yes (Primary Anchor)** | `ApplicationComponent` (**Application / System**) | **Core anchor for applications.** Sync active/production & planned apps (`granularity: system`). |
| **Design** | `cmdb_ci_information_object` | **Optional** | `DataObject` (**Data Entity**) | Sync only key enterprise data entities if populated in APM. |
| **Manage Technical Services** | `cmdb_ci_service_auto` / `cmdb_ci_service_discovered` *(Application Service)* | **Selective (Prod Only)** | `Service` (**Service**) — *or collapse into parent `ApplicationComponent` links* | **Crucial anti-bloat rule:** Do *not* import Dev/Test/UAT instances as separate EA components. Use the **Production** Application Service to bridge the logical Business App to its runtime integrations and hosting infrastructure. |
| **Manage Technical Services** | `cmdb_ci_service_technical` / `service_offering` *(Technical Service)* | **Yes** | `Grouping <<Technology Platform>>` (**Technology Platform**) or `Service` | Maps cleanly to Technology Platforms (e.g., *Enterprise Kubernetes*, *AWS Landing Zone*, *Managed Postgres*). |
| **Manage Technical Services** | `cmdb_ci_k8s_cluster`, `cmdb_ci_cloud_service_account`, `cmdb_ci_db_instance` | **Aggregated Only** | `Node` (**Infrastructure / Host**) or `SystemSoftware` (**Runtime / Software**) | Sync **platform/cluster/managed-DB level** hosting nodes, **NOT** individual VMs, pods, or containers. |
| **APM / TPM** | `sn_apm_tpm_software_model` / `cmdb_model` *(Tech Portfolio Mgmt)* | **Yes (Attributes)** | `SystemSoftware` (`version`, `eol_date`) | High-value EA signal for technology obsolescence and EOL risk reporting. |
| **Foundation** | `sys_user_group` | **Yes (Referenced Only)** | `Role` (**Owner / Team**) | Sync only groups referenced as `owned_by` / `managed_by` / `support_group` on synced CIs. |
| **Relationships** | `cmdb_rel_ci` | **Aggregated Only** | `Serving` (*Hosts / Uses*) & `Flow` (*Integrates With*) | Collapse multi-hop CMDB infra chains (`Business App -> Prod App Service -> Server -> Cluster`) into clean EA links (`Cluster --[Hosts]--> Business App`). |

### What About `Application Platform`?
ServiceNow CSDM does not enforce a single universal "Application Platform" table (organizations vary between parent/child `cmdb_ci_business_app` records, APM Application Categories/Families, or Product Models).
- **Recommended Pattern**: Govern `ApplicationPlatform` (`<<Application Platform>>`) in **Git (EA-owned)**, or map it read-only from a single agreed portfolio field on `cmdb_ci_business_app` (e.g., `application_category` or a custom `u_application_platform` reference).

---

## 2. What NOT to Sync (Avoiding a CMDB Replica)

To keep the EA repository simple, fast, and useful at the architectural level, **explicitly exclude**:

1. **Ephemeral Compute & Low-Level Infra**: Individual EC2 instances, VMs (`cmdb_ci_vm_instance`), Kubernetes pods, load balancer pools, IP addresses, network ports, and storage volumes.
2. **Non-Production Environments**: Dev, Test, QA, Sandbox, and UAT `cmdb_ci_service_auto` instances (unless a specific shared non-prod platform is architecturally significant).
3. **Operational Noise**: Incidents, Change Requests, Problems, Discovery logs, and patch schedules (keep those in ServiceNow; link to them via URL if needed).
4. **Unclassified / Orphan CIs**: Discovered software packages (`cmdb_ci_spkg`) without a parent Business Application or Technical Service.

---

## 3. Ideal ServiceNow Setup to Enable Clean, High-Confidence Sync

If you are working with your ServiceNow / CMDB team, these **5 practices** make synchronization effortless without over-engineering ServiceNow:

1. **Keep `cmdb_ci_business_app` Clean as the Application Spine**:
   - Every real application should have a `cmdb_ci_business_app` record with: `name`, `sys_id`, `install_status` / `life_cycle_stage`, `owned_by` / `support_group`, and `business_criticality`.
2. **Link Each Business App to at Least One Production `cmdb_ci_service_auto`**:
   - This single CSDM link (`Business App <--[Consumes]-- Prod App Service`) is what lets the AI ingestion agent trace from logical apps down to production hosting platforms and upstream/downstream integrations.
3. **Tag Environment Clearly (`environment = production`)**:
   - Allows the sync connector to filter strictly to Production topology, cutting CMDB volume by 60–80% immediately.
4. **Use a Dedicated Read-Only Integration Account & Incremental Queries**:
   - Grant read-only Table API access **only** to the ~6–8 CSDM tables listed above.
   - Poll incrementally using `sys_updated_on>=<last_sync_timestamp>` rather than full table dumps.
5. **Enforce Field-Level Ownership (Prevents Sync Wars)**:
   - **ServiceNow Owns (High Confidence ≥ 0.90 → Auto-Merge)**: `lifecycle`, `owner`, `servicenow_sys_id`, aggregated `Hosts` links, and `eol_date`.
   - **EA Repository Owns (Never Overwritten by CMDB)**: `parent_platform`, `Capability` mappings, logical `Flow` integrations extracted from Confluence/Draw.io/Mermaid, and Target-State Scenario branches.
   - **Deep-Link Back to ServiceNow**: Store `servicenow_url` (`https://<instance>.service-now.com/nav_to.do?uri=cmdb_ci_business_app.do?sys_id=<id>`) on every synced element so anyone needing server-level detail jumps straight to ServiceNow in one click.
