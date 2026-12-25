import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, isDevMode } from '@angular/core';
import * as i0 from "@angular/core";
export class ApiService {
    http = inject(HttpClient);
    baseUrl = this.resolveBaseUrl();
    resolveBaseUrl() {
        const configured = globalThis.__SHREE_SETU_API__?.trim();
        if (configured) {
            const baseUrl = configured.replace(/\/+$/, '');
            if (!isDevMode() && !baseUrl.startsWith('https://')) {
                throw new Error('The production API URL must use HTTPS.');
            }
            return baseUrl;
        }
        return '/api';
    }
    headers() {
        const token = localStorage.getItem('shree_setu_token');
        return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    }
    login(organisationSlug, email, password) {
        return this.http.post(`${this.baseUrl}/auth/login`, {
            organisation_slug: organisationSlug,
            email,
            password,
        });
    }
    get(path) {
        return this.http.get(`${this.baseUrl}${path}`, { headers: this.headers() });
    }
    post(path, body) {
        return this.http.post(`${this.baseUrl}${path}`, body, { headers: this.headers() });
    }
    patch(path, body) {
        return this.http.patch(`${this.baseUrl}${path}`, body, { headers: this.headers() });
    }
    static ɵfac = function ApiService_Factory(__ngFactoryType__) { return new (__ngFactoryType__ || ApiService)(); };
    static ɵprov = /*@__PURE__*/ i0.ɵɵdefineInjectable({ token: ApiService, factory: ApiService.ɵfac, providedIn: 'root' });
}
(() => { (typeof ngDevMode === "undefined" || ngDevMode) && i0.ɵsetClassMetadata(ApiService, [{
        type: Injectable,
        args: [{ providedIn: 'root' }]
    }], null, null); })();
