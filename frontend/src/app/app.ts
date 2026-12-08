import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline, alertCircleOutline, arrowBackOutline, arrowForwardOutline, barChartOutline, businessOutline, calendarOutline, checkboxOutline, checkmarkCircleOutline, checkmarkOutline,
  closeOutline, closeCircleOutline, cloudOfflineOutline, cloudUploadOutline, copyOutline, createOutline,
  documentTextOutline, listOutline, downloadOutline, helpCircleOutline, homeOutline, informationCircleOutline, keyOutline,
  linkOutline, lockClosedOutline, peopleOutline, refreshOutline, searchOutline, sendOutline, shieldCheckmarkOutline,
  timeOutline, trashOutline, mailOutline, warningOutline, menuOutline, logOutOutline, logoWhatsapp, shareSocialOutline,
} from 'ionicons/icons';
import { LanguageService } from './core/i18n/language.service';
import { FocusOnNavigationService } from './core/a11y/focus-on-navigation.service';

@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet],
  template: `<ion-app><ion-router-outlet /></ion-app>`,
})
export class App {
  constructor() {
    addIcons({
      addOutline, alertCircleOutline, arrowBackOutline, arrowForwardOutline, barChartOutline, businessOutline, calendarOutline, checkboxOutline, checkmarkCircleOutline, checkmarkOutline,
      closeOutline, closeCircleOutline, cloudOfflineOutline, cloudUploadOutline, copyOutline, createOutline,
  documentTextOutline, listOutline, downloadOutline, helpCircleOutline, homeOutline, informationCircleOutline, keyOutline,
      linkOutline, lockClosedOutline, peopleOutline, refreshOutline, searchOutline, sendOutline, shieldCheckmarkOutline,
  timeOutline, trashOutline, mailOutline, warningOutline, menuOutline, logOutOutline, logoWhatsapp, shareSocialOutline,
    });
    inject(LanguageService).init();
    inject(FocusOnNavigationService).init();
  }
}
