import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProductType, ProductTypeValues } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';
import { Product, ProductCreatePayload } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { EntityMultiPickerComponent } from '@shared/components/entity-multi-picker/entity-multi-picker.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { BrandsReferenceApiService } from '../../services/brands-reference-api.service';
import { CategoriesReferenceApiService } from '../../services/categories-reference-api.service';
import { ProductsApiService } from '../../services/products-api.service';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import { productTypeLabels, weightUnitOptions } from '../product-views';

/** `decimal` numeric fields — server validates `numeric|min:0`, sent as strings so no float is invented. */
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

/**
 * `image` and every `images.*` entry carry the same rule on both product
 * requests — `image|mimes:jpeg,png,jpg,webp|max:5000`. One pair of constants
 * for the cover and the gallery, because two copies are how the two limits
 * drift apart.
 */
const PRODUCT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
/** Laravel's `max:5000` counts kilobytes, not megabytes. */
const PRODUCT_IMAGE_MAX_BYTES = 5_000 * 1024;
const PRODUCT_IMAGE_ACCEPT = PRODUCT_IMAGE_TYPES.join(',');

/** Rejects a file the server would 422 on, before the multipart write goes out. */
function validateProductImage(file: File): string | null {
  return PRODUCT_IMAGE_TYPES.includes(file.type) && file.size <= PRODUCT_IMAGE_MAX_BYTES
    ? null
    : 'products.form.errors.imageInvalid';
}

/**
 * Create or edit a vendor-owned product draft.
 *
 * **No `status` field anywhere on this form.** `StoreProductRequest` and
 * `UpdateProductRequest` both mark `status` `['prohibited']` — a vendor can
 * only ever produce a `DRAFT`; moving it to `UNDER_REVIEW` is the detail
 * page's "Submit for review" button, calling
 * `ProductsApiService.submitForReview()`, never a value this form writes.
 *
 * **No pricing, tax or currency fields either.** Neither request validates
 * `tax_class_id` or anything price-shaped; pricing lives on `variants`, which
 * has no vendor-api write route in Phase 1 (out of scope, confirmed against
 * the routes file rather than assumed).
 *
 * **Categories replace wholesale.** `categories` is `sometimes|array` on
 * update — an untouched edit omits the key entirely so the stored set is left
 * alone, mirroring the coupon form's restriction-picker convention.
 *
 * **The image is a direct multipart upload, not a presigned-upload flow.**
 * `image` is validated with Laravel's `image` rule on both requests — an
 * actual uploaded file, not an S3 key — so this form sends it exactly like
 * every other single-image field in this codebase (`toRequestBody` already
 * knows to switch the whole payload to `multipart/form-data` when `image` is
 * a `File`), and `ProductsApiService.updateRecord()` routes a multipart save
 * through `_method=PUT` spoofing (PHP does not populate `$_FILES` for a real
 * `PUT`). The Core module's `presigned-upload` endpoint is not used here.
 */
@Component({
  selector: 'app-product-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    AvatarFieldComponent,
    EntityMultiPickerComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './product-form.component.html',
  styleUrl: './product-form.component.scss',
})
export class ProductFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProductsApiService);
  private readonly brandsApi = inject(BrandsReferenceApiService);
  private readonly categoriesApi = inject(CategoriesReferenceApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = PRODUCT_PERMISSIONS;
  readonly types = ProductTypeValues;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly productId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** Current cover image, handed to `app-avatar-field` as its starting preview. */
  readonly currentImageUrl = signal<string | null>(null);
  /** Set when `app-avatar-field` rejects a pick; blocks the submit. */
  readonly imageError = signal<string | null>(null);
  private selectedImageFile: File | null = null;

  /** The cover picker's own rules and `accept` list, not the avatar defaults. */
  readonly validateImage = validateProductImage;
  readonly imageAccept = PRODUCT_IMAGE_ACCEPT;

  /** Gallery additions queued for this save: `file -> preview URL`. */
  readonly galleryPreviews = signal<{ file: File; url: string }[]>([]);
  readonly dragging = signal(false);

  /** `images` is `array|max:10` on both product requests. */
  protected readonly maxImages = 10;

  galleryFull = computed(() => this.galleryPreviews().length >= this.maxImages);

  onGalleryInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addGalleryFiles(input.files);
    // Re-picking the same file after removing it fires no `change` unless the
    // input is emptied first.
    input.value = '';
  }

  onGalleryDragOver(event: DragEvent): void {
    if (this.galleryFull() || this.busy()) {
      return;
    }

    event.preventDefault();
    this.dragging.set(true);
  }

  onGalleryDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onGalleryDrop(event: DragEvent): void {
    // Always prevented: without it the browser navigates away from the
    // half-filled form to render the dropped file.
    event.preventDefault();
    this.dragging.set(false);

    if (this.galleryFull() || this.busy()) {
      return;
    }

    this.addGalleryFiles(event.dataTransfer?.files ?? null);
  }

  readableSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  private addGalleryFiles(list: FileList | null): void {
    for (const file of Array.from(list ?? [])) {
      if (this.galleryPreviews().length >= this.maxImages) {
        this.toast.error('products.form.errors.tooManyImages');
        break;
      }
      if (validateProductImage(file)) {
        this.toast.error('products.form.errors.imageInvalid');
        continue;
      }
      this.galleryPreviews.update((entries) => [
        ...entries,
        { file, url: URL.createObjectURL(file) },
      ]);
    }
  }

  removeGalleryImage(index: number): void {
    this.galleryPreviews.update((entries) => {
      const [removed] = entries.splice(index, 1);
      if (removed) {
        URL.revokeObjectURL(removed.url);
      }
      return [...entries];
    });
  }

  private revokeGalleryPreviews(): void {
    for (const entry of this.galleryPreviews()) {
      URL.revokeObjectURL(entry.url);
    }
  }

  /** Stays false until the picker is touched, so an untouched edit omits `categories`. */
  private readonly categoriesTouched = signal(false);

  readonly isCreateMode = computed(() => this.productId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'products.form.createTitle' : 'products.form.editTitle',
  );

  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly weightUnitOptions = translatedComputed(() => weightUnitOptions(this.i18n));

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('products.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('products.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('products.form.fields.name'), required: true },
    { controlName: 'slug', label: this.i18n.instant('products.form.fields.localeSlug') },
    {
      controlName: 'description',
      label: this.i18n.instant('products.form.fields.description'),
      multiline: true,
      rows: 4,
    },
  ]);

  readonly brandSource: EntitySelectSource = (query) => this.brandsApi.list(query);
  readonly categorySource: EntitySelectSource = (query) => this.categoriesApi.list(query);

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      slug: this.fb.control<string>(''),
      description: this.fb.control<string>(''),
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      slug: this.fb.control<string>(''),
      description: this.fb.control<string>(''),
    }),
    type: this.fb.control<ProductType>(ProductType.SIMPLE, Validators.required),
    sku: this.fb.control<string>(''),
    slug: this.fb.control<string>(''),
    brand_id: this.fb.control<number | null>(null),
    categories: this.fb.control<number[]>([]),
    weight: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    weight_unit: this.fb.control<WeightUnit | null>(null),
    width: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    height: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    depth: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    dimension_unit: this.fb.control<string>(''),
    sort_order: this.fb.control<number | null>(null, Validators.min(1)),
    is_featured: this.fb.control(false),
  });

  constructor() {
    // An object URL is a document-lifetime reference: navigating away from a
    // half-filled form without submitting used to leak every queued file for
    // as long as the tab stayed open. The cover preview is `app-avatar-field`'s
    // own URL and it revokes that itself; these gallery ones are this form's.
    this.destroyRef.onDestroy(() => this.revokeGalleryPreviews());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.productId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    // Queued gallery files are not form state, so a reader who had dropped ten
    // photos in and then navigated away lost all of them without a prompt.
    return (
      this.form.dirty ||
      this.categoriesTouched() ||
      this.selectedImageFile !== null ||
      this.galleryPreviews().length > 0
    );
  }

  onCategoriesChanged(): void {
    this.categoriesTouched.set(true);
  }

  /**
   * A field-level message for one of the plain controls on this form.
   *
   * The translatable name/slug/description fields, the brand select and the
   * category picker each render their own; everything else had no error row
   * at all, so a mapped 422 key landed on a control that displayed nothing
   * and the reader saw only the form-level summary with no field to fix.
   */
  error(
    control:
      | 'slug'
      | 'sku'
      | 'type'
      | 'weight'
      | 'weight_unit'
      | 'width'
      | 'height'
      | 'depth'
      | 'dimension_unit'
      | 'sort_order',
  ): string | null {
    return fieldError(this.form.controls[control], {
      pattern: 'validation.decimal',
      min: 'validation.min',
    });
  }

  /** `app-avatar-field` only emits files that already passed {@link validateImage}. */
  onImageFile(file: File | null): void {
    this.selectedImageFile = file;
    this.form.markAsDirty();
  }

  onImageValidation(message: string | null): void {
    this.imageError.set(message);
  }

  reload(): void {
    const id = this.productId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/products']);
  }

  submit(): void {
    // A cover image rejected by `validateImage` has no form control to fail
    // on, so without this half the guard the save went out anyway and came
    // back as a 422 on `image`. The message is already under the drop zone.
    if (this.imageError() || !this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.productId();
    const includeCategories = id === null || this.categoriesTouched();

    const payload: ProductCreatePayload = {
      en: {
        name: raw.en.name,
        slug: blankToNull(raw.en.slug),
        description: blankToNull(raw.en.description),
      },
      ar: {
        name: raw.ar.name,
        slug: blankToNull(raw.ar.slug),
        description: blankToNull(raw.ar.description),
      },
      type: raw.type,
      sku: blankToNull(raw.sku),
      slug: blankToNull(raw.slug),
      brand_id: raw.brand_id,
      weight: blankToNull(raw.weight),
      weight_unit: raw.weight_unit,
      width: blankToNull(raw.width),
      height: blankToNull(raw.height),
      depth: blankToNull(raw.depth),
      dimension_unit: blankToNull(raw.dimension_unit),
      sort_order: raw.sort_order,
      is_featured: raw.is_featured ? 1 : 0,
      ...(includeCategories ? { categories: raw.categories } : {}),
      ...(this.selectedImageFile ? { image: this.selectedImageFile } : {}),
      ...(this.galleryPreviews().length > 0
        ? { images: this.galleryPreviews().map((entry) => entry.file) }
        : {}),
    };

    const request: Observable<unknown> =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.categoriesTouched.set(false);
        this.selectedImageFile = null;
        this.revokeGalleryPreviews();
        this.galleryPreviews.set([]);
        this.toast.success(id === null ? 'products.form.created' : 'products.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(
        tap((product) => {
          if (!product) {
            this.status.set('not-found');
            return;
          }
          this.patch(product);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(product: Product): void {
    this.form.patchValue({
      en: {
        name: translationField(product.translations, 'en', 'name'),
        slug: translationField(product.translations, 'en', 'slug'),
        description: translationField(product.translations, 'en', 'description'),
      },
      ar: {
        name: translationField(product.translations, 'ar', 'name'),
        slug: translationField(product.translations, 'ar', 'slug'),
        description: translationField(product.translations, 'ar', 'description'),
      },
      type: product.type,
      sku: product.sku ?? '',
      slug: product.slug ?? '',
      brand_id: product.brand_id,
      categories: (product.categories ?? []).map((category) => category.id),
      weight: product.weight !== null ? String(product.weight) : '',
      weight_unit: product.weight_unit,
      width: product.width !== null ? String(product.width) : '',
      height: product.height !== null ? String(product.height) : '',
      depth: product.depth !== null ? String(product.depth) : '',
      dimension_unit: product.dimension_unit ?? '',
      sort_order: product.sort_order,
      is_featured: product.is_featured,
    });

    this.currentImageUrl.set(product.image_url);
    this.categoriesTouched.set(false);
    this.selectedImageFile = null;
    this.imageError.set(null);
    this.form.markAsPristine();
  }
}

/** An empty optional field is `null`, which is what "unset" means server-side. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
