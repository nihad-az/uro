/* Ads on urowesk.com (Google AdSense). Everything is off until `client` is filled in.
   client: your publisher ID, e.g. 'ca-pub-1234567890123456' (AdSense > Account)
   slots:  the ad unit IDs (AdSense > Ads > By ad unit > Display ads), numbers only
             tool = under the browser tracker and the adept checklist
             read = in the guide
   After changing this file: npm run site, then upload the site folder. The build also writes ads.txt.
   No ads are shown next to download buttons, in the live demo or in the Uro app. */
window.URO_ADS = {
  client: 'ca-pub-7656281387501624',
  slots: { tool: '', read: '' }
};
