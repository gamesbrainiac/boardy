import { setDefaultTimeout } from '@cucumber/cucumber';

// Extension-host steps poll for state; allow more than Cucumber's 5s default.
setDefaultTimeout(30_000);
