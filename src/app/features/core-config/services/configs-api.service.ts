import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CoreConfigMap } from '../models/core-config.model';

/**
 * Storefront config — `Modules/Core/routes/vendor-api.php`
 * (`Modules/Core/App/Http/Controllers/Vendor/CoreConfigController`), gated by
 * `vendorPermission:vendor.configs.show`. Returns the platform-wide
 * `general` section (`getWebClientConfigs()`).
 */
@Injectable({ providedIn: 'root' })
export class ConfigsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'configs';

  index(): Observable<CoreConfigMap | undefined> {
    return this.api.get<CoreConfigMap>(this.resourcePath);
  }
}
