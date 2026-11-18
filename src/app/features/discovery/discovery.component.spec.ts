import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
import { DiscoveryComponent } from './discovery.component';
import { DiscoveryApiService, VendorPublicationWorkspace } from './discovery-api.service';
describe('Vendor discovery workspace privacy', () => {
  it('clears the former workspace and ignores late responses after switching stores', async () => {
    const activeTenantId = signal<number | null>(1);
    const responses: Subject<VendorPublicationWorkspace>[] = [];
    const api = {
      workspace: vi.fn(() => {
        const response = new Subject<VendorPublicationWorkspace>();
        responses.push(response);
        return response;
      }),
    };
    await TestBed.configureTestingModule({
      providers: [
        { provide: WorkspaceStore, useValue: { activeTenantId } },
        { provide: I18nService, useValue: { language: signal('en') } },
        { provide: DiscoveryApiService, useValue: api },
      ],
    })
      .overrideComponent(DiscoveryComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const fixture = TestBed.createComponent(DiscoveryComponent);
    fixture.detectChanges();
    responses[0]!.next({
      opted_in: true,
      offers: [],
      pagination: { current_page: 1, last_page: 1 },
    });
    expect(fixture.componentInstance.optedIn).toBe(true);
    activeTenantId.set(2);
    fixture.detectChanges();
    expect(fixture.componentInstance.workspace()).toBeNull();
    expect(fixture.componentInstance.optedIn).toBe(false);
    responses[0]!.next({
      opted_in: true,
      offers: [],
      pagination: { current_page: 1, last_page: 1 },
    });
    expect(fixture.componentInstance.workspace()).toBeNull();
    responses[1]!.next({
      opted_in: false,
      offers: [],
      pagination: { current_page: 1, last_page: 1 },
    });
    expect(fixture.componentInstance.workspace()?.opted_in).toBe(false);
  });
});
