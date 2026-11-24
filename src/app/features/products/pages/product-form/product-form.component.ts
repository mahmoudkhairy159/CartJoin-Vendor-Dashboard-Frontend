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
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { EntityMultiPickerComponent } from '@shared/components/entity-multi-picker/entity-multi-picker.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { FileDropZoneComponent } from '@shared/components/file-drop-zone/file-drop-zone.component';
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
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntityMultiPickerComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    FileDropZoneComponent,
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

  /** Current image, shown until a new one is picked; `null` once cleared/replaced. */
  readonly currentImageUrl = signal<string | null>(null);
  readonly currentImageSources = signal<Product['image_variants']>(undefined);
  readonly selectedImagePreview = signal<string | null>(null);
  private selectedImageFile: File | null = null;
  private coverRemoved = false;
  readonly coverPreviews = computed(() => {
    const selected = this.selectedImagePreview();
    const url = selected ?? this.currentImageUrl();
    return url ? [{ url, name: '', sources: selected ? undefined : this.currentImageSources() }] : [];
  });

  /** Gallery additions queued for this save: `file -> preview URL`. */
  readonly galleryPreviews = signal<{ file: File; url: string }[]>([]);

  /** Bumped to clear the file-drop-zone native inputs (image / gallery). */
  readonly imageClearToken = signal(0);
  readonly galleryClearToken = signal(0);

  /** House upload limits — mirrored from the backend's `images.*` rules. */
  protected readonly maxImages = 10;
  private readonly maxImageBytes = 5_000 * 1024; // `max:5000` = 5 MB (kilobytes)
  private readonly acceptedMimes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];

  galleryFull = computed(() => this.galleryPreviews().length >= this.maxImages);

  /** Drop-zone render model: object URLs + file names. */
  readonly galleryPreviewEntries = computed(() =>
    this.galleryPreviews().map((entry) => ({ url: entry.url, name: entry.file.name })),
  );

  onGallerySelected(input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.addGalleryFiles(files);
  }

  /** Drag-and-drop entry point (shared with the picker via the drop zone component). */
  onGalleryDropped(files: File[]): void {
    this.addGalleryFiles(files);
  }

  private addGalleryFiles(files: File[]): void {
    for (const file of files) {
      if (this.galleryPreviews().length >= this.maxImages) {
        this.toast.error('products.form.errors.tooManyImages');
        break;
      }
      if (!this.acceptedMimes.includes(file.type) || file.size > this.maxImageBytes) {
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

  /** Stays false until the picker is touched, so an untouched edit omits `categories`. */
  private readonly categoriesTouched = signal(false);

  readonly isCreateMode = computed(() => this.productId() === null);

  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly weightUnitOptions = translatedComputed(() => weightUnitOptions(this.i18n));

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('products.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('products.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('products.form.fields.name'), required: true },
    {
      controlName: 'description',
      label: this.i18n.instant('products.form.fields.description'),
      multiline: true,
      rows: 4,
    },
    { controlName: 'meta_title', label: this.i18n.instant('products.form.fields.seoTitle') },
    {
      controlName: 'meta_description',
      label: this.i18n.instant('products.form.fields.seoDescription'),
      multiline: true,
      rows: 3,
    },
  ]);

  readonly resolveBrand = (id: number) => this.brandsApi.show(id);
  readonly brandLabels = signal<Readonly<Record<number, string>>>({});
  readonly brandSource: EntitySelectSource = (query) => this.brandsApi.list(query);
  readonly categoryLabels = signal<Readonly<Record<number, string>>>({});
  readonly categorySource: EntitySelectSource = (query) =>
    this.categoriesApi.list(query).pipe(
      tap((page) =>
        this.categoryLabels.update((labels) => ({
          ...labels,
          ...Object.fromEntries(
            (page?.items ?? []).map((category) => [category.id, category.name]),
          ),
        })),
      ),
    );

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: this.fb.control<string>(''),
      meta_title: this.fb.control('', Validators.maxLength(255)),
      meta_description: this.fb.control(''),
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: this.fb.control<string>(''),
      meta_title: this.fb.control('', Validators.maxLength(255)),
      meta_description: this.fb.control(''),
    }),
    type: this.fb.control<ProductType>(ProductType.SIMPLE, Validators.required),
    sku: this.fb.control<string>('', Validators.maxLength(255)),
    brand_id: this.fb.control<number | null>(null),
    categories: this.fb.control<number[]>([]),
    weight: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    weight_unit: this.fb.control<WeightUnit | null>(null),
    width: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    height: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    depth: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
    dimension_unit: this.fb.control<string>('', Validators.maxLength(10)),
    sort_order: this.fb.control<number | null>(null, Validators.min(1)),
  });

  constructor() {
    // An object URL is a document-lifetime reference: navigating away from a
    // half-filled form without submitting used to leak the last picked file
    // for as long as the tab stayed open.
    this.destroyRef.onDestroy(() => {
      this.revokePreview();
      this.clearGalleryPreviews();
    });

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
   * The translatable fields, the brand select and the
   * category picker each render their own; everything else had no error row
   * at all, so a mapped 422 key landed on a control that displayed nothing
   * and the reader saw only the form-level summary with no field to fix.
   */
  error(
    control:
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

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.setSingleImage(file);
  }

  /** Drag-and-drop entry point for the single image drop zone. */
  onImageDropped(files: File[]): void {
    this.setSingleImage(files[0] ?? null);
  }

  removeCoverImage(): void {
    if (this.selectedImagePreview()) {
      this.clearSelectedImage();
      return;
    }
    this.currentImageUrl.set(null);
    this.coverRemoved = true;
    this.imageClearToken.update((token) => token + 1);
    this.form.markAsDirty();
  }

  clearSelectedImage(): void {
    this.imageClearToken.update((token) => token + 1);
    this.setSingleImage(null);
  }

  private setSingleImage(file: File | null): void {
    if (file && (!this.acceptedMimes.includes(file.type) || file.size > this.maxImageBytes)) {
      this.imageClearToken.update((token) => token + 1);
      this.toast.error('products.form.errors.imageInvalid');
      return;
    }

    this.selectedImageFile = file;
    this.revokePreview();
    this.selectedImagePreview.set(file ? URL.createObjectURL(file) : null);
    this.form.markAsDirty();
  }

  /** Releases the current preview's object URL, if there is one. */
  private revokePreview(): void {
    const preview = this.selectedImagePreview();
    if (preview) {
      URL.revokeObjectURL(preview);
      this.selectedImagePreview.set(null);
    }
  }

  private clearGalleryPreviews(): void {
    for (const { url } of this.galleryPreviews()) {
      URL.revokeObjectURL(url);
    }
    this.galleryPreviews.set([]);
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
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.productId();
    const includeCategories = id === null || this.categoriesTouched();

    const payload: ProductCreatePayload = {
      en: {
        name: raw.en.name,
        description: blankToNull(raw.en.description),
        meta_title: blankToNull(raw.en.meta_title),
        meta_description: blankToNull(raw.en.meta_description),
      },
      ar: {
        name: raw.ar.name,
        description: blankToNull(raw.ar.description),
        meta_title: blankToNull(raw.ar.meta_title),
        meta_description: blankToNull(raw.ar.meta_description),
      },
      type: raw.type,
      sku: blankToNull(raw.sku),
      brand_id: raw.brand_id,
      weight: blankToNull(raw.weight),
      weight_unit: raw.weight_unit,
      width: blankToNull(raw.width),
      height: blankToNull(raw.height),
      depth: blankToNull(raw.depth),
      dimension_unit: blankToNull(raw.dimension_unit),
      sort_order: raw.sort_order,
      ...(includeCategories ? { categories: raw.categories } : {}),
      ...(this.selectedImageFile
        ? { image: this.selectedImageFile }
        : this.coverRemoved
          ? { image: null }
          : {}),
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
        this.revokePreview();
        this.clearGalleryPreviews();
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
    this.coverRemoved = false;
    this.brandLabels.set(
      product.brand_id && product.brand?.name ? { [product.brand_id]: product.brand.name } : {},
    );
    this.categoryLabels.set(
      Object.fromEntries(
        (product.categories ?? [])
          .filter((category) => category.name)
          .map((category) => [category.id, category.name!]),
      ),
    );
    this.form.patchValue({
      en: {
        name: translationField(product.translations, 'en', 'name'),
        description: translationField(product.translations, 'en', 'description'),
        meta_title: translationField(product.translations, 'en', 'meta_title'),
        meta_description: translationField(product.translations, 'en', 'meta_description'),
      },
      ar: {
        name: translationField(product.translations, 'ar', 'name'),
        description: translationField(product.translations, 'ar', 'description'),
        meta_title: translationField(product.translations, 'ar', 'meta_title'),
        meta_description: translationField(product.translations, 'ar', 'meta_description'),
      },
      type: product.type,
      sku: product.sku ?? '',
      brand_id: product.brand_id,
      categories: (product.categories ?? []).map((category) => category.id),
      weight: product.weight !== null ? String(product.weight) : '',
      weight_unit: product.weight_unit,
      width: product.width !== null ? String(product.width) : '',
      height: product.height !== null ? String(product.height) : '',
      depth: product.depth !== null ? String(product.depth) : '',
      dimension_unit: product.dimension_unit ?? '',
      sort_order: product.sort_order,
    });

    this.currentImageUrl.set(product.image_url);
    this.currentImageSources.set(product.image_variants);
    this.categoriesTouched.set(false);
    this.selectedImageFile = null;
    this.revokePreview();
    this.clearGalleryPreviews();
    this.form.markAsPristine();
  }
}

/** An empty optional field is `null`, which is what "unset" means server-side. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
