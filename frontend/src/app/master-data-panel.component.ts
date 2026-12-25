import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface MasterDataField {
  key: string;
  label: string;
  type: 'text' | 'tel' | 'textarea' | 'select' | 'phone';
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  pattern?: string;
  optionalLabel?: string;
  options?: Array<{ value: string; label: string }>;
  countryCodeKey?: string;
}

export interface MasterDataEntry {
  id: string;
  name: string;
  details?: string;
}

@Component({
  selector: 'app-master-data-panel',
  imports: [CommonModule, FormsModule],
  template: `
    <aside class="master-data-panel" [attr.aria-label]="title + ' management'">
      <div class="master-data-panel-heading">
        <div>
          <p>{{ caption }}</p>
          <h2>{{ title }}</h2>
        </div>
        <span>{{ entries.length }}</span>
      </div>

      <div class="master-data-content">
        <form class="master-data-form" (ngSubmit)="save.emit()">
          @for (field of fields; track field.key) {
            <label [for]="field.key">
              {{ field.label }}
              @if (field.optionalLabel) { <span class="optional-label">{{ field.optionalLabel }}</span> }
            </label>
            @if (field.type === 'phone') {
              <div class="phone-field-row">
                <select [attr.aria-label]="field.label + ' country code'"
                  [name]="field.countryCodeKey ?? 'country_code'"
                  [(ngModel)]="model[field.countryCodeKey ?? 'country_code']"
                  [required]="field.required ?? false">
                  @for (option of field.options ?? []; track option.value) {
                    <option [value]="option.value">{{ option.label }}</option>
                  }
                </select>
                <input [id]="field.key" [name]="field.key" [(ngModel)]="model[field.key]"
                  type="tel" [attr.maxlength]="field.maxLength ?? null"
                  [required]="field.required ?? false" [placeholder]="field.placeholder ?? ''"
                  [attr.pattern]="field.pattern ?? null"
                  [attr.aria-label]="field.label">
              </div>
            } @else if (field.type === 'textarea') {
              <textarea [id]="field.key" [name]="field.key" [(ngModel)]="model[field.key]"
                [attr.maxlength]="field.maxLength ?? null" [required]="field.required ?? false"
                [placeholder]="field.placeholder ?? ''" rows="2"></textarea>
            } @else if (field.type === 'select') {
              <select [id]="field.key" [name]="field.key" [(ngModel)]="model[field.key]"
                [required]="field.required ?? false">
                @for (option of field.options ?? []; track option.value) {
                  <option [value]="option.value">{{ option.label }}</option>
                }
              </select>
            } @else {
              <input [id]="field.key" [name]="field.key" [(ngModel)]="model[field.key]"
                [type]="field.type" [attr.maxlength]="field.maxLength ?? null"
                [required]="field.required ?? false" [placeholder]="field.placeholder ?? ''"
                [attr.pattern]="field.pattern ?? null">
            }
          }
          <button type="submit" class="primary" [disabled]="saving || !isValid">
            {{ saving ? 'Saving...' : submitLabel }}
          </button>
          @if (editing) {
            <button type="button" class="master-data-cancel" [disabled]="saving" (click)="cancel.emit()">Cancel</button>
          }
        </form>

        <section class="master-data-records" [attr.aria-label]="listLabel">
          <div class="master-data-list-heading">
            <span>{{ listLabel }}</span>
            <span class="master-data-list-count">{{ entries.length }}</span>
          </div>
          <ul class="master-data-list">
            @for (entry of entries; track entry.id) {
              <li>
                <span class="master-data-initial">{{ initials(entry.name) }}</span>
                <span class="master-data-details">
                  <strong>{{ entry.name }}</strong>
                  @if (entry.details) { <small>{{ entry.details }}</small> }
                </span>
                @if (canEdit) {
                  <button type="button" class="master-data-edit" (click)="edit.emit(entry)">Edit</button>
                }
              </li>
            } @empty {
              <li class="master-data-empty">{{ emptyLabel }}</li>
            }
          </ul>
        </section>
      </div>
    </aside>
  `,
})
export class MasterDataPanelComponent {
  @Input() title = '';
  @Input() caption = 'DIRECTORY';
  @Input() fields: MasterDataField[] = [];
  @Input() entries: MasterDataEntry[] = [];
  @Input() model: Record<string, string> = {};
  @Input() saving = false;
  @Input() canEdit = false;
  @Input() submitLabel = 'Add';
  @Input() editing = false;
  @Input() listLabel = 'Saved records';
  @Input() emptyLabel = 'No records yet.';
  @Output() readonly save = new EventEmitter<void>();
  @Output() readonly edit = new EventEmitter<MasterDataEntry>();
  @Output() readonly cancel = new EventEmitter<void>();

  get isValid(): boolean {
    return this.fields
      .every(field => {
        if (field.type === 'phone') {
          const countryCode = this.model[field.countryCodeKey ?? 'country_code']?.trim() ?? '';
          const value = this.model[field.key]?.trim() ?? '';
          if (!countryCode) return false;
          if (!value) return !field.required;
          return /^\d{6,15}$/.test(value.replace(/[\s().-]/g, ''));
        }
        const value = this.model[field.key]?.trim() ?? '';
        if (field.required && !value) return false;
        if (!value) return true;
        return !field.pattern || new RegExp(`^(?:${field.pattern})$`).test(value);
      });
  }

  initials(name: string): string {
    return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }
}
