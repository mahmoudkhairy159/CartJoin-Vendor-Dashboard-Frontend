import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLinkComponent } from './entity-link.component';
import { EntityType, entityCommands, auditEntityType } from '@shared/utils/entity-destinations';
import { signInWith, vendorAdminWithPermissions } from '../../../../testing/session.stub';

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link [type]="type" [id]="id" [name]="name"><bdi>Acme</bdi></app-entity-link>`,
})
class Host {
  type: EntityType = 'product';
  id: number | null = 42;
  name: string | null | undefined;
}

describe('Vendor catalog links', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideRouter([])] });
  });

  it('links categories for CUSTOM staff and drops the link when the session ends', () => {
    const session = signInWith([]);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.type = 'category';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')?.getAttribute('href')).toBe('/categories/42');

    session.clear();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Acme');
  });

  it('keeps brand names unlinked until the role grants brands.show', () => {
    const session = signInWith([]);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.type = 'brand';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();

    const admin = vendorAdminWithPermissions([]);
    session.setVendorAdmin({ ...admin, role: { ...admin.role!, permissions: ['brands.show'] } });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')?.getAttribute('href')).toBe('/brands/42');
  });
});

describe('EntityLinkComponent', () => {
  let allowed: boolean;
  beforeEach(() => {
    allowed = true;
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        { provide: SessionStore, useValue: { vendorAdmin: () => ({ role: {} }) } },
        { provide: PermissionService, useValue: { has: () => allowed } },
      ],
    });
  });
  it('renders a real anchor with the model id and preserves bidi content', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/products/42');
    expect(fixture.nativeElement.querySelector('a bdi').textContent).toBe('Acme');
  });
  it('keeps text readable without a link when permission is missing', () => {
    allowed = false;
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Acme');
  });
  for (const name of ['Acme', 'متجر', 'INV-2026-0042']) {
    it(`shows the readable label without internal ID metadata: ${name}`, () => {
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.name = name;
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent.trim()).toBe(name);
      expect(fixture.nativeElement.querySelector('.app-entity-label__id')).toBeNull();
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/products/42');
    });
  }
  it('retains an isolated ID fallback when the readable name is missing', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name = null;
    fixture.detectChanges();
    const fallback = fixture.nativeElement.querySelector('.app-entity-label__id');
    expect(fallback.textContent).toBe('#42');
    expect(fallback.getAttribute('dir')).toBe('ltr');
  });
  it('never creates broken links for absent or invalid identifiers', () => {
    for (const id of [null, undefined, 0, -1, NaN, 1.5, Infinity])
      expect(entityCommands('product', id)).toBeNull();
    expect(entityCommands('order', 3)).toEqual(['/orders', 3]);
    // No actor type resolves to a detail page on this surface in Phase 1 (see
    // `entity-destinations.ts`'s `auditEntityType` doc comment).
    expect(auditEntityType('tenant_admin')).toBeNull();
    expect(auditEntityType('unknown_model')).toBeNull();
    expect(auditEntityType('admin')).toBeNull();
    expect(auditEntityType('user')).toBeNull();
  });
});
