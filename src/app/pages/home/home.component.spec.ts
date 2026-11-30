import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HomeComponent } from './home.component';
import { provideRouter } from '@angular/router';
import { signal, WritableSignal } from '@angular/core';
import { TranslationService } from '../../core/services/translation.service';
import { AuthService } from '../../core/services/auth.service';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let translationService: TranslationService;
  let isAuthenticatedSignal: WritableSignal<boolean>;

  beforeEach(async () => {
    isAuthenticatedSignal = signal(false);

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        TranslationService,
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: isAuthenticatedSignal.asReadonly(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    translationService = TestBed.inject(TranslationService);
    translationService.setLanguage('fr');
    fixture.detectChanges();
  });

  afterEach(() => {
    translationService.setLanguage('fr');
  });

  it('should create and render navbar with language selector', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    const langSelector = compiled.querySelector('app-language-selector');
    expect(langSelector).toBeTruthy();
  });

  it('should translate navbar and hero content when language changes', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Connexion');
    expect(compiled.textContent).toContain('Podomètre');

    translationService.setLanguage('en');
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Sign In');
    expect(compiled.textContent).toContain('Pedometer');
  });

  it('should render unauthenticated CTAs when user is not logged in', () => {
    isAuthenticatedSignal.set(false);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    // Navbar has login link and register button
    const navLogin = compiled.querySelector('header a[routerlink="/login"]');
    const navRegister = compiled.querySelector('header a[routerlink="/register"]');
    const navDashboard = compiled.querySelector('header a[routerlink="/dashboard"]');
    expect(navLogin).toBeTruthy();
    expect(navRegister).toBeTruthy();
    expect(navDashboard).toBeNull();

    // Hero has register primary CTA and features anchor
    const heroCtas = compiled.querySelectorAll('section a');
    const heroRegister = compiled.querySelector('section a[routerlink="/register"]');
    expect(heroRegister?.textContent?.trim()).toContain('Commencer gratuitement');

    // Bottom CTA has register button and subtle login link
    const allSections = compiled.querySelectorAll('section');
    const ctaSection = allSections[allSections.length - 1];
    expect(ctaSection?.textContent).toContain('Commencer gratuitement');
    expect(ctaSection?.textContent).toContain('Déjà un compte ? Se connecter');
  });

  it('should render authenticated CTAs when user is logged in', () => {
    isAuthenticatedSignal.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    // Navbar has member space button, but no login/register
    const navLogin = compiled.querySelector('header a[routerlink="/login"]');
    const navRegister = compiled.querySelector('header a[routerlink="/register"]');
    const navDashboard = compiled.querySelector('header a[routerlink="/dashboard"]');
    expect(navLogin).toBeNull();
    expect(navRegister).toBeNull();
    expect(navDashboard).toBeTruthy();
    expect(navDashboard?.textContent?.trim()).toBe('Espace Membre');

    // Hero has single primary CTA to dashboard
    const heroDashboard = compiled.querySelector('section a[routerlink="/dashboard"]');
    expect(heroDashboard).toBeTruthy();
    expect(heroDashboard?.textContent?.trim()).toContain('Accéder à mon espace');

    // Bottom CTA has single dashboard button and no login link
    const allSections = compiled.querySelectorAll('section');
    const ctaSection = allSections[allSections.length - 1];
    expect(ctaSection?.textContent).toContain('Accéder à mon espace');
    expect(ctaSection?.textContent).not.toContain('Déjà un compte ? Se connecter');
  });

  it('should highlight the active pedometer, fall detection, and inactivity reminder', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    // Concept section is removed
    const concept = compiled.querySelector('#concept');
    expect(concept).toBeNull();

    // Features section with active items
    const features = compiled.querySelector('#features');
    expect(features?.textContent).toContain('Détection de chute en temps réel');
    expect(features?.textContent).toContain('Podomètre');
    expect(features?.textContent).toContain('temps de contact au sol (expérimental)');
    expect(features?.textContent).toContain('Rappel anti-inactivité prolongée');
    expect(features?.textContent).not.toContain('Stimulation haptique à distance');
    expect(features?.textContent).not.toContain('Disponible · Edge AI');
    expect(features?.textContent).not.toContain('Bientôt disponible');
  });

  it('should display the wordplay note in French and hide it in English', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Le saviez-vous ?');
    expect(compiled.textContent).toContain('« Kicks » est le terme familier désignant les baskets et chaussures');
    expect(component.showWordplay()).toBeTrue();

    translationService.setLanguage('en');
    fixture.detectChanges();
    expect(component.showWordplay()).toBeFalse();
    expect(compiled.textContent).not.toContain('Did you know?');
    expect(compiled.textContent).not.toContain('Le saviez-vous ?');
  });

  it('should render the shoe photo and toggle interactive simulation modes', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const img = compiled.querySelector('img[src="/images/shoe_clip_device.avif"]');
    expect(img).toBeTruthy();

    // Default simulation is walk
    expect(component.activeSimulation()).toBe('walk');
    expect(compiled.textContent).toContain('6 420 pas');
    expect(compiled.textContent).toContain('114 SPM');

    // Switch to fall simulation
    component.setSimulation('fall');
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Chute détectée par IA embarquée');

    // Switch to idle simulation
    component.setSimulation('idle');
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Station assise prolongée');
  });

  it('should render the showcase section with web tab by default and allow switching tabs and screenshots', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const showcase = compiled.querySelector('#showcase');
    expect(showcase).toBeTruthy();
    expect(showcase?.textContent).toContain('Découvrez les applications en action');

    // Default tab is Web
    expect(component.activeAppTab()).toBe('web');
    expect(component.selectedWebScreenshot()).toBe(0);
    const webImg = compiled.querySelector('#showcase img') as HTMLImageElement;
    expect(webImg.src).toContain('/images/screenshots/web_showcase_3d_stairs_up.avif');

    // Switch web screenshot
    component.selectWebScreenshot(1);
    fixture.detectChanges();
    const webImg2 = compiled.querySelector('#showcase img') as HTMLImageElement;
    expect(webImg2.src).toContain('/images/screenshots/web_showcase_studio_capture.avif');

    // Switch to Mobile tab
    component.setAppTab('mobile');
    fixture.detectChanges();
    expect(component.activeAppTab()).toBe('mobile');
    const mobileImg = compiled.querySelector('#showcase img') as HTMLImageElement;
    expect(mobileImg.src).toContain('/images/screenshots/mobile_showcase_dashboard.avif');

    // Switch mobile screenshot
    component.selectMobileScreenshot(1);
    fixture.detectChanges();
    const mobileImg2 = compiled.querySelector('#showcase img') as HTMLImageElement;
    expect(mobileImg2.src).toContain('/images/screenshots/mobile_showcase_steps_history.avif');

    // Switch to Emergency tab
    component.setAppTab('emergency');
    fixture.detectChanges();
    expect(component.activeAppTab()).toBe('emergency');
    expect(component.selectedEmergencyScreenshot()).toBe(0);
    const emergencyImg = compiled.querySelector('#showcase img') as HTMLImageElement;
    expect(emergencyImg.src).toContain('/images/screenshots/emergency_showcase_fall_detected.avif');

    // Switch emergency step
    component.selectEmergencyScreenshot(3);
    fixture.detectChanges();
    const emergencyImg2 = compiled.querySelector('#showcase img') as HTMLImageElement;
    expect(emergencyImg2.src).toContain('/images/screenshots/emergency_showcase_fall_dashboard.avif');
  });

  it('should render the prototypes history section and allow selecting prototype steps', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const protoSection = compiled.querySelector('#prototypes');
    expect(protoSection).toBeTruthy();
    expect(protoSection?.textContent).toContain('Banc d\'Essai Arduino');

    expect(component.selectedPrototype()).toBe(0);
    const protoImg = protoSection?.querySelector('img') as HTMLImageElement;
    expect(protoImg.src).toContain('/images/screenshots/prototype_1_raspberry_arduino.avif');

    component.selectPrototype(1);
    fixture.detectChanges();
    const protoImg2 = protoSection?.querySelector('img') as HTMLImageElement;
    expect(protoImg2.src).toContain('/images/screenshots/prototype_2_esp32_breadboard.avif');
    expect(protoSection?.textContent).toContain('composants ont été directement fixés à la colle époxy');
  });

  it('should render the Android APK download link in the hero section', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const apkLink = compiled.querySelector('[data-testid="home-download-apk-link"]') as HTMLAnchorElement;
    expect(apkLink).toBeTruthy();
    expect(apkLink.getAttribute('href')).toBe(
      'https://github.com/daverck/health-kicks-mobile/releases/latest/download/healthkicks-mobile.apk'
    );
  });
});
