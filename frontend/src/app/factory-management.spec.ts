import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { App } from './app';
import { ApiService, Factory, Receipt } from './api.service';
import { MasterDataPanelComponent } from './master-data-panel.component';
import { By } from '@angular/platform-browser';

describe('Factory management', () => {
  const factory: Factory = { id: 'factory-1', name: 'Existing Factory', address: null, is_active: true };
  const api = {
    patch: vi.fn((_path: string, payload: { is_active: boolean }) => of({ ...factory, ...payload })),
    delete: vi.fn((_path: string) => of(undefined)),
  };

  beforeEach(async () => {
    localStorage.clear();
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
  });

  it('lets admins deactivate, reactivate and delete factories with confirmation', () => {
    const app = TestBed.createComponent(App).componentInstance;
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    app.factories.set([factory]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);

    app.toggleFactoryStatus(factory.id);
    expect(api.patch).toHaveBeenLastCalledWith('/factories/factory-1/status', { is_active: false });
    expect(app.factoryPanelEntries()[0].status).toBe('Inactive');
    app.toggleFactoryStatus(factory.id);
    expect(api.patch).toHaveBeenLastCalledWith('/factories/factory-1/status', { is_active: true });
    expect(app.factoryPanelEntries()[0].status).toBe('Active');
    confirm.mockReturnValue(false);
    app.deleteFactory(factory.id);
    expect(api.delete).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    app.deleteFactory(factory.id);
    expect(api.delete).toHaveBeenCalledWith('/factories/factory-1');
    expect(app.factories()).toEqual([]);
    confirm.mockRestore();
  });

  it('shows the deactivation option when deleting a referenced factory fails', () => {
    const app = TestBed.createComponent(App).componentInstance;
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    app.factories.set([factory]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.delete.mockReturnValueOnce(throwError(() => ({
      error: { detail: 'Factory is used by inward receipts and cannot be deleted. Deactivate it instead.' },
    })));
    app.deleteFactory(factory.id);
    expect(app.factories()).toHaveLength(1);
    expect(app.error()).toContain('Deactivate it instead');
    confirm.mockRestore();
  });

  it('renders factory actions only for admins', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.activePage.set('factories');
    app.factories.set([factory]);
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const menu = root.querySelector<HTMLDetailsElement>('.factory-actions');
    const summary = root.querySelector<HTMLElement>('[aria-label="Actions for Existing Factory"]');
    expect(menu).not.toBeNull();
    expect(summary).not.toBeNull();
    summary?.click();
    fixture.detectChanges();
    expect(menu?.open).toBe(true);
    const deactivate = Array.from(root.querySelectorAll<HTMLButtonElement>('.factory-actions-list button'))
      .find(button => button.textContent?.trim() === 'Deactivate');
    expect(deactivate).not.toBeNull();
    deactivate?.click();
    expect(api.patch).toHaveBeenCalledWith('/factories/factory-1/status', { is_active: false });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Existing receipts will be kept'));
    fixture.detectChanges();
    expect(menu?.open).toBe(false);
    summary?.click();
    fixture.detectChanges();
    expect(root.querySelector('.factory-actions-list')?.textContent).toContain('Reactivate');
    app.user.set({ id: 'staff', email: 'staff@example.com', display_name: 'Staff', role: 'staff', is_active: true });
    fixture.detectChanges();
    expect(root.querySelectorAll('.master-data-actions-column button')).toHaveLength(0);
    expect(root.querySelector('.factory-actions')).toBeNull();
    confirm.mockRestore();
  });

  it('closes the actions menu on Escape and outside click', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.activePage.set('factories');
    app.factories.set([factory]);
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const menu = root.querySelector<HTMLDetailsElement>('.factory-actions');
    const summary = root.querySelector<HTMLElement>('.factory-actions summary');
    expect(menu).not.toBeNull();
    expect(summary).not.toBeNull();
    if (!menu || !summary) return;
    summary.click();
    expect(menu.open).toBe(true);
    summary.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(menu.open).toBe(false);
    summary.click();
    expect(menu.open).toBe(true);
    document.body.click();
    expect(menu.open).toBe(false);
  });

  it('positions the menu within the viewport and closes it when the table scrolls', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.activePage.set('factories');
    app.factories.set([factory]);
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    fixture.detectChanges();
    const panel = fixture.debugElement.query(By.directive(MasterDataPanelComponent)).componentInstance as MasterDataPanelComponent;
    const menu: HTMLDetailsElement = fixture.nativeElement.querySelector('.factory-actions');
    const summary = menu.querySelector('summary')!;
    const list = menu.querySelector<HTMLElement>('.factory-actions-list')!;
    vi.spyOn(summary, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(window.innerWidth - 30, window.innerHeight - 40, 30, 32),
    );
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 130, 80));
    menu.open = true;
    panel.onFactoryMenuToggle(menu);
    expect(list.style.left).toBe(`${window.innerWidth - 138}px`);
    expect(list.style.top).toBe(`${window.innerHeight - 124}px`);

    document.dispatchEvent(new Event('scroll'));
    expect(menu.open).toBe(false);
  });

  it('deletes a factory through the actions menu after confirmation', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.activePage.set('factories');
    app.factories.set([factory]);
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLElement>('.factory-actions summary')?.click();
    root.querySelector<HTMLButtonElement>('.factory-actions-delete')?.click();
    expect(api.delete).toHaveBeenCalledWith('/factories/factory-1');
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Factories used by receipts cannot be deleted'));
    expect(app.factories()).toEqual([]);
    confirm.mockRestore();
  });

  it('shows live factory counts and opens the add form from the heading', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.activePage.set('factories');
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    app.factories.set([factory, { ...factory, id: 'inactive', name: 'Inactive Factory', is_active: false }]);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const counts = Array.from(root.querySelectorAll('.factory-summary strong')).map(element => element.textContent?.trim());
    expect(counts).toEqual(['2', '1', '1']);
    expect(root.querySelectorAll('.master-data-add')).toHaveLength(0);
    const add = root.querySelector<HTMLButtonElement>('.factory-add');
    expect(add).not.toBeNull();
    add?.click();
    const panel = fixture.debugElement.query(By.directive(MasterDataPanelComponent)).componentInstance as MasterDataPanelComponent;
    expect(panel.formOpen()).toBe(true);
    fixture.detectChanges();
    expect(root.querySelector('.master-data-drawer')).not.toBeNull();
  });

  it('keeps the factory edit drawer and status filter working', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.activePage.set('factories');
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    app.factories.set([factory, { ...factory, id: 'inactive', name: 'Inactive Factory', is_active: false }]);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[aria-label="Edit Existing Factory"]')?.click();
    fixture.detectChanges();
    expect(root.querySelector('.master-data-drawer h3')?.textContent).toContain('Update details');
    root.querySelector<HTMLButtonElement>('.master-data-drawer-close')?.click();
    fixture.detectChanges();
    expect(root.querySelector('.master-data-drawer')).toBeNull();

    const filter = root.querySelector<HTMLSelectElement>('select[name="masterDataStatus"]');
    expect(filter).not.toBeNull();
    if (!filter) return;
    filter.value = 'Inactive';
    filter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector('.master-data-table tbody')?.textContent).toContain('Inactive Factory');
    expect(root.querySelector('.master-data-table tbody')?.textContent).not.toContain('Existing Factory');
  });

  it('limits inactive factories to their existing receipt when selecting a factory', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.factories.set([
      { id: 'active', name: 'Active factory', address: null, is_active: true },
      { id: 'old', name: 'Old factory', address: null, is_active: false },
      { id: 'other', name: 'Other inactive', address: null, is_active: false },
    ]);
    const receipt: Receipt = {
      id: 'receipt-1', receipt_number: 'RCV-001', factory_id: 'old', party_id: 'party-1',
      receipt_date: '2026-12-18', lr_number: 'LR-001', challan_number: null,
      challan_date: null, notes: null, lines: [],
    };
    app.receipts.set([receipt]);
    app.openModal();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const newOptions = Array.from(root.querySelectorAll<HTMLOptionElement>('select[name="factory"] option'))
      .map(option => option.textContent?.trim());
    expect(newOptions).toContain('Active factory');
    expect(newOptions).not.toContain('Old factory');
    app.closeModal();
    app.openChallanEditor(receipt);
    fixture.detectChanges();
    const editOptions = Array.from(root.querySelectorAll<HTMLOptionElement>('select[name="editFactory"] option'))
      .map(option => option.textContent?.trim());
    expect(editOptions).toContain('Old factory (Inactive)');
    expect(editOptions).not.toContain('Other inactive');
  });
});
