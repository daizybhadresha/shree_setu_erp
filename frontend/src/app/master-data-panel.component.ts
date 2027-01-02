import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, ElementRef, EventEmitter, HostListener, inject, Input, OnChanges, Output, signal, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideSearch, LucideDownload, LucidePlus, LucideX, LucideUsersRound, LucideCircleCheck, LucideCircleMinus, LucidePencil, LucideEllipsisVertical, LucideListFilter } from '@lucide/angular';

export interface MasterDataField {
  key: string;
  label: string;
  type: 'text' | 'tel' | 'number' | 'textarea' | 'select' | 'phone';
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  pattern?: string;
  min?: number;
  step?: number;
  optionalLabel?: string;
  options?: Array<{ value: string; label: string }>;
  countryCodeKey?: string;
}

export interface MasterDataEntry {
  id: string;
  name: string;
  details?: string;
  values?: Record<string, string | number | null>;
  status?: 'Active' | 'Inactive' | string;
  searchValues?: unknown[];
}

export interface MasterDataColumn {
  key: string;
  label: string;
  sortable?: boolean;
  filterType?: 'text' | 'select' | 'date' | 'number';
}

@Component({
  selector: 'app-master-data-panel',
  imports: [CommonModule, FormsModule, LucideSearch, LucideDownload, LucidePlus, LucideX, LucideUsersRound, LucideCircleCheck, LucideCircleMinus, LucidePencil, LucideEllipsisVertical, LucideListFilter],
  template: `
    <aside class="master-data-panel" [class.master-data-panel--reference]="referenceDesign" [attr.aria-label]="title + ' management'">
      @if (showSummary) {
        <section class="factory-summary" [attr.aria-label]="title + ' summary'">
          <article><span class="factory-summary-icon" aria-hidden="true"><svg lucideUsersRound [size]="16"></svg></span><div><strong>{{ entries.length }}</strong><small>{{ title === 'Parties' ? 'Total Parties' : 'Total ' + title }}</small></div></article>
          <article><span class="factory-summary-icon factory-summary-icon--active" aria-hidden="true"><svg lucideCircleCheck [size]="16"></svg></span><div><strong>{{ activeEntryCount }}</strong><small>{{ referenceDesign ? 'Active' : 'Active' }}</small></div></article>
          <article><span class="factory-summary-icon factory-summary-icon--inactive" aria-hidden="true"><svg lucideCircleMinus [size]="16"></svg></span><div><strong>{{ entries.length - activeEntryCount }}</strong><small>{{ referenceDesign ? 'Inactive Parties' : 'Inactive' }}</small></div></article>
        </section>
      }
      <div class="master-data-toolbar">
        <label class="master-data-search">
          <span class="visually-hidden">Search</span>
          <svg lucideSearch class="master-data-search-icon" [size]="16" aria-hidden="true"></svg>
          <input type="search" [ngModel]="search" (ngModelChange)="onSearchChange($event)" name="masterDataSearch" [placeholder]="searchPlaceholder">
          @if (referenceDesign && search) { <button type="button" class="master-search-clear" (click)="clearSearch()" aria-label="Clear search"><svg lucideX [size]="16" aria-hidden="true"></svg></button> }
        </label>
        @if (!referenceDesign) {
        <label class="master-data-filter">
          <span>Status</span>
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1" name="masterDataStatus">
            <option value="All">All statuses</option>
            @for (status of statusOptions; track status) { <option [value]="status">{{ status }}</option> }
          </select>
        </label>
        }
        @if (referenceDesign) {
          <label class="master-data-filter">
            <span>Sort by</span>
            <select [(ngModel)]="sortKey" (ngModelChange)="page = 1" name="mobileSort">
              <option value="">Sort by</option>
              <option value="name">{{ nameColumnLabel }}</option>
              @for (column of columns; track column.key) {
                @if (column.sortable !== false) { <option [value]="column.key">{{ column.label }}</option> }
              }
              <option value="status">Status</option>
            </select>
          </label>
          <button type="button" class="master-data-tool-button" [disabled]="!sortKey" (click)="sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'" [attr.aria-label]="sortDirection === 'asc' ? 'Sort descending' : 'Sort ascending'" [title]="sortDirection === 'asc' ? 'Sort descending' : 'Sort ascending'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</button>
        }
        @if (referenceDesign && hasActiveFilters) {
          <button type="button" class="master-clear-filters" (click)="clearFilters()">Clear all filters</button>
        }
        <details class="master-export-menu">
          <summary class="master-data-tool-button"><svg lucideDownload [size]="16" aria-hidden="true"></svg> Export</summary>
          <div class="master-export-options">
            <p class="master-export-hint">{{ selectedIds.size ? selectedIds.size + ' selected records' : 'All filtered records' }}</p>
            <button type="button" (click)="exportData('xlsx')"><strong class="export-file-icon export-file-icon--excel">X</strong><span>Excel workbook<small>.xlsx</small></span></button>
            <button type="button" (click)="exportData('csv')"><strong class="export-file-icon">CSV</strong><span>CSV file<small>.csv</small></span></button>
          </div>
        </details>
        @if (canEdit && showAddButton) {
          <button type="button" class="primary master-data-add" (click)="openNewForm()">
            <svg lucidePlus [size]="16" aria-hidden="true"></svg>
            {{ submitLabel.startsWith('Update') ? 'Add record' : submitLabel }}
          </button>
        }
      </div>

      @if (referenceDesign) {
        <div class="master-mobile-filters" aria-label="Column filters">
          @for (column of filterColumns; track column.key) {
            <ng-container *ngTemplateOutlet="columnFilter; context: { $implicit: column }"></ng-container>
          }
        </div>
      }

      <ng-template #columnFilter let-column>
        <details #filterMenu class="column-filter" (toggle)="onFilterToggle(filterMenu, column.key)" (keydown.escape)="closeFilterMenu(filterMenu, $event)">
          <summary [class.column-filter--active]="filterValues[column.key]" [attr.aria-label]="'Filter ' + column.label" [title]="'Filter ' + column.label">
            <svg lucideListFilter [size]="15" aria-hidden="true"></svg><span class="mobile-filter-label">{{ column.label }}</span>
          </summary>
          <div class="column-filter-popover" [attr.aria-label]="column.label + ' filter'">
            <label>{{ column.label }}
              @if (column.filterType === 'select') {
                <select [(ngModel)]="filterDraft" aria-label="Filter value">
                  <option value="">All {{ column.label }}</option>
                  @for (value of columnFilterOptions(column.key); track value) { <option [value]="value">{{ value }}</option> }
                </select>
              } @else {
                <input [type]="column.filterType ?? 'text'" [(ngModel)]="filterDraft" aria-label="Filter value" (keydown.enter)="applyFilter(column.key, filterMenu)">
              }
            </label>
            <div class="column-filter-actions">
              <button type="button" (click)="clearColumnFilter(column.key, filterMenu)">Clear</button>
              <button type="button" class="primary" (click)="applyFilter(column.key, filterMenu)">Apply</button>
            </div>
          </div>
        </details>
      </ng-template>

      <div class="master-data-content">
        <section class="master-data-records" [attr.aria-label]="listLabel">
          <div class="master-data-table-wrap">
            <table class="master-data-table">
              <thead>
                <tr>
                  <th class="master-select-column"><input type="checkbox" aria-label="Select all filtered records" [checked]="allFilteredSelected" (change)="selectAllFiltered($any($event.target).checked)"></th>
                  <th [attr.aria-sort]="sortKey === 'name' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'"><button type="button" (click)="setSort('name')">{{ nameColumnLabel }} <span>{{ sortKey === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕' }}</span></button>@if (referenceDesign) { <ng-container *ngTemplateOutlet="columnFilter; context: { $implicit: filterColumns[0] }"></ng-container> }</th>
                  @for (column of columns; track column.key) {
                    <th [attr.aria-sort]="column.sortable !== false ? (sortKey === column.key ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none') : null">
                      @if (column.sortable !== false) {
                        <button type="button" (click)="setSort(column.key)">{{ column.label }} <span>{{ sortKey === column.key ? (sortDirection === 'asc' ? '↑' : '↓') : '↕' }}</span></button>
                      } @else {
                        {{ column.label }}
                      }
                      @if (referenceDesign) { <ng-container *ngTemplateOutlet="columnFilter; context: { $implicit: column }"></ng-container> }
                    </th>
                  }
                  <th [attr.aria-sort]="sortKey === 'status' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'"><button type="button" (click)="setSort('status')">Status <span>{{ sortKey === 'status' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕' }}</span></button>@if (referenceDesign) { <ng-container *ngTemplateOutlet="columnFilter; context: { $implicit: filterColumns[filterColumns.length - 1] }"></ng-container> }</th>
                  <th class="master-data-actions-column">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of pagedEntries; track entry.id) {
                  <tr [class.master-row-selected]="selectedIds.has(entry.id)">
                    <td class="master-select-column"><input type="checkbox" [attr.aria-label]="'Select ' + entry.name" [checked]="selectedIds.has(entry.id)" (change)="toggleSelected(entry.id, $any($event.target).checked)"></td>
                    <td>
                      <div class="master-data-name-cell">
                        <span class="master-data-initial">{{ initials(entry.name) }}</span>
                        <strong>{{ entry.name }}</strong>
                      </div>
                    </td>
                    @for (column of columns; track column.key) {
                      <td [attr.data-label]="column.label">{{ entry.values?.[column.key] ?? '—' }}</td>
                    }
                    <td class="master-data-status-cell"><span class="master-data-status" [class.master-data-status--inactive]="(entry.status ?? 'Active') !== 'Active'"><i></i>{{ entry.status ?? 'Active' }}</span></td>
                    <td class="master-data-actions-column">
                      @if (canEdit) {
                        @if (canManageStatus) {
                          <button type="button" class="factory-action factory-action--edit" [disabled]="saving" (click)="edit.emit(entry)" aria-label="Edit {{ entry.name }}" title="Edit {{ entry.name }}">
                            <svg lucidePencil [size]="16" aria-hidden="true"></svg><span>Edit</span>
                          </button>
                          <details #actions class="factory-actions" (toggle)="onFactoryMenuToggle(actions)" (keydown.escape)="closeFactoryMenu(actions, $event)" (focusout)="onFactoryMenuFocusOut(actions, $event)">
                            <summary class="factory-action factory-action--menu" [attr.aria-label]="'Actions for ' + entry.name" title="Actions for {{ entry.name }}"><svg lucideEllipsisVertical [size]="16" aria-hidden="true"></svg></summary>
                            <div class="factory-actions-list">
                              <button type="button" [disabled]="saving" (click)="actions.open = false; toggleStatus.emit(entry)">{{ entry.status === 'Inactive' ? 'Reactivate' : 'Deactivate' }}</button>
                              <button type="button" class="factory-actions-delete" [disabled]="saving" (click)="actions.open = false; deleteRecord.emit(entry)">Delete</button>
                            </div>
                          </details>
                        } @else {
                          <button type="button" class="master-data-edit" (click)="edit.emit(entry)" aria-label="Edit {{ entry.name }}">✎</button>
                          <button type="button" class="master-data-more" aria-label="More actions">⋮</button>
                        }
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr class="master-data-empty-row"><td class="master-data-empty" [attr.colspan]="columns.length + 4">{{ hasActiveFilters ? 'No records match your search or filters.' : emptyLabel }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <footer class="master-data-pagination">
            <span>Showing {{ filteredEntries.length ? ((currentPage - 1) * pageSize + 1) : 0 }}–{{ filteredEntries.length ? (((currentPage - 1) * pageSize + pagedEntries.length)) : 0 }} of {{ filteredEntries.length }} records</span>
            <div>
              <label>Rows per page
                <select [(ngModel)]="pageSize" (ngModelChange)="page = 1" name="masterDataPageSize"><option [ngValue]="10">10</option><option [ngValue]="25">25</option><option [ngValue]="50">50</option></select>
              </label>
              <button type="button" class="master-data-page-arrow" (click)="setPage(page - 1)" [disabled]="page <= 1">‹</button>
              @for (pageNumber of pageNumbers; track pageNumber) {
                <button type="button" class="master-data-page" [class.master-data-page--active]="pageNumber === page" (click)="setPage(pageNumber)">{{ pageNumber }}</button>
              }
              <button type="button" class="master-data-page-arrow" (click)="setPage(page + 1)" [disabled]="page >= totalPages">›</button>
            </div>
          </footer>
        </section>
      </div>

      @if (formOpen()) {
        <div class="master-data-backdrop" (click)="closeForm()"></div>
        <aside class="master-data-drawer" [attr.aria-label]="editing ? 'Edit record' : 'Add record'">
          <header>
            <div>
              <span>{{ editing ? 'EDIT RECORD' : 'NEW RECORD' }}</span>
              <h3>{{ editing ? 'Update details' : 'Add details' }}</h3>
            </div>
            <button type="button" class="master-data-drawer-close" (click)="closeForm()" aria-label="Close">×</button>
          </header>
          <form class="master-data-drawer-form" (ngSubmit)="submitForm(); formOpen.set(false)">
            @for (field of fields; track field.key) {
              <label [for]="'drawer-' + field.key">
                {{ field.label }}
                @if (field.optionalLabel) { <span class="optional-label">{{ field.optionalLabel }}</span> }
              </label>
              @if (field.type === 'phone') {
                <div class="phone-field-row">
                  <select [attr.aria-label]="field.label + ' country code'" [name]="'drawer-' + (field.countryCodeKey ?? 'country_code')"
                    [(ngModel)]="model[field.countryCodeKey ?? 'country_code']" [required]="field.required ?? false">
                    @for (option of field.options ?? []; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                  </select>
                  <input [id]="'drawer-' + field.key" [name]="'drawer-' + field.key" [ngModel]="model[field.key]" (ngModelChange)="onFieldChange(field.key, $event)"
                    type="tel" [attr.maxlength]="field.maxLength ?? null" [required]="field.required ?? false"
                    [placeholder]="field.placeholder ?? ''" [attr.pattern]="field.pattern ?? null">
                </div>
              } @else if (field.type === 'textarea') {
                <textarea [id]="'drawer-' + field.key" [name]="'drawer-' + field.key" [ngModel]="model[field.key]" (ngModelChange)="onFieldChange(field.key, $event)"
                  [attr.maxlength]="field.maxLength ?? null" [required]="field.required ?? false"
                  [placeholder]="field.placeholder ?? ''" rows="3"></textarea>
              } @else if (field.type === 'select') {
                <select [id]="'drawer-' + field.key" [name]="'drawer-' + field.key" [ngModel]="model[field.key]" (ngModelChange)="onFieldChange(field.key, $event)"
                  [required]="field.required ?? false">
                  @for (option of field.options ?? []; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                </select>
              } @else {
                <input [id]="'drawer-' + field.key" [name]="'drawer-' + field.key" [ngModel]="model[field.key]" (ngModelChange)="onFieldChange(field.key, $event)"
                  [type]="field.type" [attr.maxlength]="field.maxLength ?? null" [required]="field.required ?? false"
                  [placeholder]="field.placeholder ?? ''" [attr.pattern]="field.pattern ?? null"
                  [attr.min]="field.min ?? null" [attr.step]="field.step ?? null">
                @if (field.key === 'pincode' && pinLookupMessage) { <small class="pin-lookup-message" [class.pin-lookup-message--error]="pinLookupError" role="status">{{ pinLookupMessage }}</small> }
              }
            }
            <footer>
              <button type="button" class="secondary" (click)="closeForm()" [disabled]="saving">Cancel</button>
              <button type="submit" class="primary" [disabled]="saving || !isValid">
                {{ saving ? 'Saving...' : submitLabel }}
              </button>
            </footer>
          </form>
        </aside>
      }
    </aside>
  `,
})
export class MasterDataPanelComponent implements OnChanges {
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly changeDetector = inject(ChangeDetectorRef);

  constructor() {
    const closeMenus = () => { this.closeFactoryMenus(); this.closeFilterMenus(); };
    document.addEventListener('scroll', closeMenus, true);
    window.addEventListener('resize', closeMenus);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('scroll', closeMenus, true);
      window.removeEventListener('resize', closeMenus);
      clearTimeout(this.searchTimer);
    });
  }

  @Input() title = '';
  @Input() caption = 'DIRECTORY';
  @Input() fields: MasterDataField[] = [];
  @Input() entries: MasterDataEntry[] = [];
  @Input() columns: MasterDataColumn[] = [];
  @Input() model: Record<string, string | number> = {};
  @Input() saving = false;
  @Input() canEdit = false;
  @Input() canManageStatus = false;
  @Input() showSummary = false;
  @Input() showAddButton = true;
  @Input() referenceDesign = false;
  @Input() nameColumnLabel = 'Name';
  @Input() searchPlaceholder = 'Search name or details';
  @Input() submitLabel = 'Add';
  @Input() editing = false;
  @Input() listLabel = 'Saved records';
  @Input() emptyLabel = 'No records yet.';
  @Output() readonly save = new EventEmitter<void>();
  @Output() readonly edit = new EventEmitter<MasterDataEntry>();
  @Output() readonly toggleStatus = new EventEmitter<MasterDataEntry>();
  @Output() readonly deleteRecord = new EventEmitter<MasterDataEntry>();
  @Output() readonly cancel = new EventEmitter<void>();

  readonly formOpen = signal(false);
  search = '';
  appliedSearch = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  statusFilter = 'All';
  filterValues: Record<string, string> = {};
  filterDraft = '';
  sortKey = 'name';
  sortDirection: 'asc' | 'desc' = 'asc';
  page = 1;
  pageSize = 10;
  selectedIds = new Set<string>();
  pinLookupMessage = '';
  pinLookupError = false;
  private pinLookupRequest = 0;

  get allFilteredSelected(): boolean {
    return this.filteredEntries.length > 0 && this.filteredEntries.every(entry => this.selectedIds.has(entry.id));
  }

  toggleSelected(id: string, selected: boolean): void {
    const next = new Set(this.selectedIds);
    if (selected) next.add(id); else next.delete(id);
    this.selectedIds = next;
  }

  selectAllFiltered(selected: boolean): void {
    const next = new Set(this.selectedIds);
    for (const entry of this.filteredEntries) {
      if (selected) next.add(entry.id); else next.delete(entry.id);
    }
    this.selectedIds = next;
  }

  get activeEntryCount(): number {
    return this.entries.filter(entry => (entry.status ?? 'Active') === 'Active').length;
  }

  get statusOptions(): string[] {
    return this.referenceDesign
      ? [...new Set(this.entries.map(entry => entry.status ?? 'Active'))].sort()
      : ['Active', 'Inactive'];
  }

  get filterColumns(): MasterDataColumn[] {
    return [{ key: 'name', label: this.nameColumnLabel }, ...this.columns, { key: 'status', label: 'Status', filterType: 'select' }];
  }

  private columnValue(entry: MasterDataEntry, key: string): string {
    const value = key === 'name' ? entry.name : key === 'status' ? entry.status ?? 'Active' : entry.values?.[key];
    return value == null || value === '—' ? '' : String(value);
  }

  columnFilterOptions(key: string): string[] {
    return [...new Set(this.entries.map(entry => this.columnValue(entry, key)).filter(Boolean))].sort();
  }

  onFieldChange(key: string, value: string | number): void {
    this.model[key] = value;
    if (key !== 'pincode') return;
    const pincode = String(value ?? '').trim();
    const request = ++this.pinLookupRequest;
    this.pinLookupMessage = '';
    this.pinLookupError = false;
    if (!pincode || !/^\d{6}$/.test(pincode)) return;
    this.pinLookupMessage = 'Looking up PIN code…';
    void fetch('https://api.postalpincode.in/pincode/' + encodeURIComponent(pincode))
      .then(response => {
        if (!response.ok) throw new Error('The PIN code service is unavailable.');
        return response.json();
      })
      .then((payload: Array<{ Status?: string; PostOffice?: Array<{ District?: string; State?: string }> | null }>) => {
        if (request !== this.pinLookupRequest || String(this.model['pincode'] ?? '').trim() !== pincode) return;
        const result = payload?.[0];
        const office = result?.PostOffice?.[0];
        if (result?.Status?.toLowerCase() !== 'success' || !office?.District || !office?.State) {
          this.pinLookupError = true;
          this.pinLookupMessage = 'No location found for this PIN code. Please check it or enter city and state manually.';
          return;
        }
        this.model['city'] = office.District;
        this.model['state'] = office.State;
        this.pinLookupMessage = 'City and state filled from PIN code. You can edit them.';
      })
      .catch(() => {
        if (request !== this.pinLookupRequest) return;
        this.pinLookupError = true;
        this.pinLookupMessage = 'Could not look up this PIN code. Check your connection or enter city and state manually.';
      });
  }

  onSearchChange(value: string): void {
    this.search = value;
    clearTimeout(this.searchTimer);
    if (!this.referenceDesign) { this.appliedSearch = value; this.page = 1; return; }
    this.searchTimer = setTimeout(() => {
      this.appliedSearch = value;
      this.page = 1;
      this.changeDetector.markForCheck();
    }, 250);
  }

  clearSearch(): void {
    clearTimeout(this.searchTimer);
    this.search = '';
    this.appliedSearch = '';
    this.page = 1;
  }

  get hasActiveFilters(): boolean {
    return Boolean(this.search.trim() || this.statusFilter !== 'All' || Object.values(this.filterValues).some(Boolean));
  }

  clearFilters(): void {
    this.clearSearch();
    this.statusFilter = 'All';
    this.filterValues = {};
    this.closeFilterMenus();
  }

  onFilterToggle(menu: HTMLDetailsElement, key: string): void {
    if (!menu.open) return;
    this.closeFilterMenus(menu);
    this.filterDraft = this.filterValues[key] ?? '';
    const anchor = menu.querySelector('summary')?.getBoundingClientRect();
    const panel = menu.querySelector<HTMLElement>('.column-filter-popover');
    if (!anchor || !panel) return;
    const bounds = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - bounds.width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(anchor.bottom + 4, window.innerHeight - bounds.height - 8))}px`;
  }

  private closeFilterMenus(except?: HTMLDetailsElement): void {
    this.element.nativeElement.querySelectorAll<HTMLDetailsElement>('.column-filter[open]').forEach(menu => {
      if (menu !== except) menu.open = false;
    });
  }

  closeFilterMenu(menu: HTMLDetailsElement, event: Event): void {
    event.stopPropagation();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }

  applyFilter(key: string, menu: HTMLDetailsElement): void {
    this.filterValues[key] = this.filterDraft.trim();
    this.page = 1;
    menu.open = false;
  }

  clearColumnFilter(key: string, menu: HTMLDetailsElement): void {
    this.filterDraft = '';
    this.applyFilter(key, menu);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['editing']?.currentValue === true) {
      this.formOpen.set(true);
    }
  }

  onFactoryMenuToggle(menu: HTMLDetailsElement): void {
    if (!menu.open) return;
    this.element.nativeElement.querySelectorAll<HTMLDetailsElement>('.factory-actions[open]').forEach(other => {
      if (other !== menu) other.open = false;
    });
    const trigger = menu.querySelector('summary');
    const list = menu.querySelector<HTMLElement>('.factory-actions-list');
    if (!trigger || !list) return;
    const anchor = trigger.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(margin, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - margin));
    const below = anchor.bottom + 4;
    const top = below + bounds.height <= window.innerHeight - margin
      ? below
      : Math.max(margin, anchor.top - bounds.height - 4);
    list.style.left = `${left}px`;
    list.style.top = `${top}px`;
  }

  private closeFactoryMenus(): void {
    this.element.nativeElement.querySelectorAll<HTMLDetailsElement>('.factory-actions[open]').forEach(menu => {
      menu.open = false;
    });
  }

  closeFactoryMenu(menu: HTMLDetailsElement, event: Event): void {
    if (!menu.open) return;
    event.stopPropagation();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }

  onFactoryMenuFocusOut(menu: HTMLDetailsElement, event: FocusEvent): void {
    if (event.relatedTarget instanceof Node && !menu.contains(event.relatedTarget)) menu.open = false;
  }

  @HostListener('document:click', ['$event'])
  closeFactoryMenusOnOutsideClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Node)) return;
    this.element.nativeElement.querySelectorAll<HTMLDetailsElement>('.factory-actions[open]').forEach(menu => {
      if (!menu.contains(target)) menu.open = false;
    });
    this.element.nativeElement.querySelectorAll<HTMLDetailsElement>('.column-filter[open]').forEach(menu => {
      if (!menu.contains(target)) menu.open = false;
    });
  }

  openNewForm(): void {
    if (!this.canEdit) return;
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.cancel.emit();
  }

  submitForm(): void {
    this.save.emit();
  }

  get filteredEntries(): MasterDataEntry[] {
    const query = (this.referenceDesign ? this.appliedSearch : this.search).trim().toLowerCase();
    let results = this.entries.filter(entry => {
      const matchesSearch = !query || [entry.name, entry.status ?? '', entry.details ?? '', ...Object.values(entry.values ?? {}), ...(entry.searchValues ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(query);
      const matchesStatus = this.statusFilter === 'All'
        || (entry.status ?? 'Active') === this.statusFilter;
      const matchesFilters = Object.entries(this.filterValues).every(([key, filter]) => {
        if (!filter) return true;
        const value = this.columnValue(entry, key);
        const type = this.filterColumns.find(column => column.key === key)?.filterType ?? 'text';
        return type === 'text' ? value.toLowerCase().includes(filter.toLowerCase()) : value === filter;
      });
      return matchesSearch && matchesStatus && matchesFilters;
    });
    if (this.sortKey) {
      results = [...results].sort((left, right) => {
        const leftValue = String(this.sortKey === 'status' ? left.status ?? 'Active' : left.values?.[this.sortKey] ?? left.name).toLowerCase();
        const rightValue = String(this.sortKey === 'status' ? right.status ?? 'Active' : right.values?.[this.sortKey] ?? right.name).toLowerCase();
        const comparison = leftValue.localeCompare(rightValue, undefined, { numeric: true });
        return this.sortDirection === 'asc' ? comparison : -comparison;
      });
    }
    return results;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredEntries.length / this.pageSize));
  }

  get currentPage(): number {
    return Math.min(this.page, this.totalPages);
  }

  get pagedEntries(): MasterDataEntry[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredEntries.slice(start, start + this.pageSize);
  }

  get pageNumbers(): number[] {
    const total = this.totalPages;
    const current = Math.min(this.page, total);
    const start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }

  setPage(page: number): void {
    this.page = Math.min(Math.max(1, page), this.totalPages);
  }

  setSort(key: string): void {
    if (this.sortKey === key) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = key;
      this.sortDirection = 'asc';
    }
  }

  exportData(format: 'csv' | 'xlsx'): void {
    clearTimeout(this.searchTimer);
    this.appliedSearch = this.search;
    const selected = this.filteredEntries.filter(entry => this.selectedIds.has(entry.id));
    const records = selected.length ? selected : this.filteredEntries;
    const headers = ['Name', ...this.columns.map(column => column.label), 'Status'];
    const rows = records.map(entry => [
      entry.name,
      ...this.columns.map(column => entry.values?.[column.key] ?? ''),
      entry.status ?? 'Active',
    ]);
    const baseName = this.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (format === 'csv') {
      const csv = [headers, ...rows].map(row => row.map(value => {
        const text = String(value ?? '');
        const safe = /^[\\s]*[=+@\\-]/.test(text) ? "'" + text : text;
        return '"' + safe.replaceAll('"', '""') + '"';
      }).join(',')).join('\\r\\n');
      this.downloadBlob(new Blob(['\\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), baseName + '.csv');
    } else {
      const workbook = this.createXlsx(headers, rows);
      this.downloadBlob(new Blob([workbook.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }), baseName + '.xlsx');
    }
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private createXlsx(headers: unknown[], rows: unknown[][]): Uint8Array {
    const xmlEscape = (value: unknown) => String(value ?? '').replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
    const columnName = (index: number) => {
      let name = '';
      for (let value = index + 1; value; value = Math.floor((value - 1) / 26)) {
        name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
      }
      return name;
    };
    const allRows = [headers, ...rows];
    const sheetRows = allRows.map((row, rowIndex) =>
      '<row r="' + (rowIndex + 1) + '">' + row.map((value, colIndex) => {
        const ref = columnName(colIndex) + (rowIndex + 1);
        const raw = String(value ?? '');
        if (typeof value === 'number' && Number.isFinite(value)) return '<c r="' + ref + '"><v>' + value + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(raw) + '</t></is></c>';
      }).join('') + '</row>',
    ).join('');
    const files: Array<{ name: string; data: Uint8Array }> = [
      { name: '[Content_Types].xml', data: this.utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>') },
      { name: '_rels/.rels', data: this.utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: this.utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Master Data" sheetId="1" r:id="rId1"/></sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: this.utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>') },
      { name: 'xl/worksheets/sheet1.xml', data: this.utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + sheetRows + '</sheetData></worksheet>') },
    ];
    return this.zipStore(files);
  }

  private utf8(value: string): Uint8Array {
    return new TextEncoder().encode(value);
  }

  private zipStore(files: Array<{ name: string; data: Uint8Array }>): Uint8Array {
    const encoder = new TextEncoder();
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;
    const u16 = (value: number) => [value & 255, (value >>> 8) & 255];
    const u32 = (value: number) => [...u16(value), ...u16(value >>> 16)];
    const crc32 = (bytes: Uint8Array) => {
      let crc = 0xffffffff;
      for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
      return (crc ^ 0xffffffff) >>> 0;
    };
    const join = (parts: Uint8Array[]) => {
      const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let cursor = 0;
      for (const part of parts) { result.set(part, cursor); cursor += part.length; }
      return result;
    };
    for (const file of files) {
      const name = encoder.encode(file.name);
      const crc = crc32(file.data);
      const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(file.data.length), ...u32(file.data.length), ...u16(name.length), ...u16(0)]);
      localParts.push(local, name, file.data);
      const central = new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(file.data.length), ...u32(file.data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]);
      centralParts.push(central, name);
      offset += local.length + name.length + file.data.length;
    }
    const centralDirectory = join(centralParts);
    const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralDirectory.length), ...u32(offset), ...u16(0)]);
    return join([...localParts, centralDirectory, end]);
  }

  get isValid(): boolean {
    return this.fields
      .every(field => {
        if (field.type === 'phone') {
          const countryCode = String(this.model[field.countryCodeKey ?? 'country_code'] ?? '').trim();
          const value = String(this.model[field.key] ?? '').trim();
          if (!countryCode) return false;
          if (!value) return !field.required;
          return /^\d{6,15}$/.test(value.replace(/[\s().-]/g, ''));
        }
        const value = String(this.model[field.key] ?? '').trim();
        if (field.required && !value) return false;
        if (!value) return true;
        return !field.pattern || new RegExp(`^(?:${field.pattern})$`).test(value);
      });
  }

  initials(name: string): string {
    return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }
}
