import bodyParser from 'body-parser';
import cors from 'cors';
import CryptoJS from 'crypto-js';
import express from 'express';
import fs from 'fs';

const ENCRYPT_KEY = '6429261E73572A2EE7AB498683EC8';

function splitKeyWithRandomNulls(key) {
  const result = [];
  for (let char of key) {
    result.push(char);
    const nullCount = Math.floor(Math.random() * 5) + 1;
    for (let i = 0; i < nullCount; i++) {
      result.push(null);
    }
  }
  return result.slice(0, -1);
}

function appendWithRandomNulls(array, element) {
  array.push(element);
  const nullCount = Math.floor(Math.random() * 5) + 1;
  for (let i = 0; i < nullCount; i++) {
    array.push(null);
  }
}

function splitIntoChunks(str, chunkSize = 50) {
  const chunks = [];
  for (let i = 0; i < str.length; i += chunkSize) {
    chunks.push(str.slice(i, i + chunkSize));
  }
  return chunks;
}

function createNestedEncryptedDataV1(inputObj) {
  const nestedStructure = [];

  for (const [key, value] of Object.entries(inputObj)) {
    const encryptedValue = CryptoJS.AES.encrypt(JSON.stringify(value), ENCRYPT_KEY).toString();

    const splitKey = splitKeyWithRandomNulls(key);

    const keyArray = [...splitKey, encryptedValue];
    nestedStructure.push(keyArray);
  }

  return nestedStructure;
}

function createNestedEncryptedDataV2(inputObj) {
  const nestedStructure = [];

  for (const [key, value] of Object.entries(inputObj)) {
    const splitKey = splitKeyWithRandomNulls(key);

    if (typeof value === 'object' && value !== null) {
      const subArray = [];

      for (const [subKey, subValue] of Object.entries(value)) {
        const splitSubKey = splitKeyWithRandomNulls(subKey);
        const encryptedSubValue = CryptoJS.AES.encrypt(JSON.stringify(subValue), ENCRYPT_KEY).toString();
        subArray.push(...splitSubKey, encryptedSubValue);
      }
      nestedStructure.push([...splitKey, subArray]);
    } else {
      const encryptedValue = CryptoJS.AES.encrypt(JSON.stringify(value), ENCRYPT_KEY).toString();
      nestedStructure.push([...splitKey, encryptedValue]);
    }
  }

  return nestedStructure;
}

function decryptNestedDataV1(nestedData) {
  try {
    const decryptedObj = {};

    nestedData.forEach((array) => {
      const encryptedValue = array[array.length - 1];
      const bytes = CryptoJS.AES.decrypt(encryptedValue, ENCRYPT_KEY);
      let decryptedValue = bytes.toString(CryptoJS.enc.Utf8);

      try {
        decryptedValue = JSON.parse(decryptedValue);
      } catch (e) {}

      const keyChars = array.slice(0, -1).filter((x) => x !== null);
      const key = keyChars.join('');

      decryptedObj[key] = decryptedValue;
    });

    return decryptedObj;
  } catch (error) {
    console.error('V1 Decryption failed:', error);
    return null;
  }
}

function decryptNestedDataV2(nestedData) {
  try {
    const decryptedObj = {};

    nestedData.forEach((array) => {
      const keyChars = array.slice(0, array.length - 1).filter((x) => x !== null);
      const key = keyChars.join('');
      const lastElement = array[array.length - 1];

      if (Array.isArray(lastElement)) {
        const subObj = {};
        let index = 0;

        while (index < lastElement.length) {
          let subKeyChars = [];

          while (index < lastElement.length) {
            const current = lastElement[index];
            if (typeof current === 'string' && current.length === 1) {
              subKeyChars.push(current);
              index++;

              while (index < lastElement.length && lastElement[index] === null) {
                index++;
              }

              if (
                index < lastElement.length &&
                typeof lastElement[index] === 'string' &&
                lastElement[index].length > 1
              ) {
                break;
              }
            } else if (typeof current === 'string' && current.length > 1) {
              break;
            } else {
              index++;
            }
          }

          const subKey = subKeyChars.join('');
          if (subKey && index < lastElement.length) {
            const encryptedSubValue = lastElement[index];
            const bytes = CryptoJS.AES.decrypt(encryptedSubValue, ENCRYPT_KEY);
            let decryptedSubValue = bytes.toString(CryptoJS.enc.Utf8);
            if (!decryptedSubValue) {
              throw new Error(`Decryption failed for sub-key: ${subKey}`);
            }
            try {
              decryptedSubValue = JSON.parse(decryptedSubValue);
            } catch (e) {}
            subObj[subKey] = decryptedSubValue;
            index++;
          } else if (subKey) {
            subObj[subKey] = null;
            console.warn(`No value found for sub-key: ${subKey}`);
          }
        }
        decryptedObj[key] = subObj;
      } else {
        const bytes = CryptoJS.AES.decrypt(lastElement, ENCRYPT_KEY);
        let decryptedValue = bytes.toString(CryptoJS.enc.Utf8);
        if (!decryptedValue) {
          throw new Error(`Decryption failed for key: ${key}`);
        }
        try {
          decryptedValue = JSON.parse(decryptedValue);
        } catch (e) {}
        decryptedObj[key] = decryptedValue;
      }
    });

    return decryptedObj;
  } catch (error) {
    console.error('V2 Decryption failed:', error);
    return null;
  }
}

function createNestedEncryptedDataV3(inputObj) {
  const nestedStructure = [];

  for (const [key, value] of Object.entries(inputObj)) {
    const result = splitKeyWithRandomNulls(key);

    const valueString = JSON.stringify(value);
    const encryptedValue = CryptoJS.AES.encrypt(valueString, ENCRYPT_KEY).toString();

    const valueChunks = splitIntoChunks(encryptedValue, 50);

    let chunkIndex = 0;
    for (let i = 0; i < result.length && chunkIndex < valueChunks.length; i++) {
      if (result[i] !== null) {
        appendWithRandomNulls(result, valueChunks[chunkIndex]);
        chunkIndex++;
      }
    }

    while (chunkIndex < valueChunks.length) {
      appendWithRandomNulls(result, valueChunks[chunkIndex]);
      chunkIndex++;
    }

    nestedStructure.push(result);
  }

  return nestedStructure;
}

function decryptNestedDataV3(nestedData) {
  try {
    const decryptedObj = {};

    nestedData.forEach((array) => {
      const keyChars = [];
      for (let i = 0; i < array.length; i++) {
        if (typeof array[i] === 'string' && array[i].length === 1) {
          keyChars.push(array[i]);
        }
      }
      const key = keyChars.join('');
      console.log('Reconstructed key:', key);

      const encryptedChunks = [];
      for (let i = 0; i < array.length; i++) {
        if (typeof array[i] === 'string' && array[i].length > 1) {
          encryptedChunks.push(array[i]);
        }
      }
      console.log('Encrypted chunks:', encryptedChunks);

      const originalEncryptedValue = encryptedChunks.join('');
      console.log('Original encrypted value:', originalEncryptedValue);

      let decryptedValue;
      try {
        const bytes = CryptoJS.AES.decrypt(originalEncryptedValue, ENCRYPT_KEY);
        decryptedValue = bytes.toString(CryptoJS.enc.Utf8);
        console.log(`Decrypted value for ${key}: ${decryptedValue}`);
        if (!decryptedValue) {
          throw new Error('Decryption failed for value');
        }
      } catch (e) {
        console.error(`Error decrypting value for key ${key}:`, e);
        decryptedObj[key] = null;
        return;
      }

      try {
        decryptedObj[key] = JSON.parse(decryptedValue);
        console.log(`Successfully decrypted ${key}:`, decryptedObj[key]);
      } catch (e) {
        console.error(`Failed to parse decrypted value for key ${key}:`, e);
        decryptedObj[key] = decryptedValue;
      }
    });

    return Object.keys(decryptedObj).length > 0 ? decryptedObj : null;
  } catch (error) {
    console.error('V3 Decryption failed:', error);
    return null;
  }
}

const app = express();
app.use(cors());
app.use(bodyParser.json());

function readDataFile() {
  const data = fs.readFileSync('data.json', 'utf8');
  return JSON.parse(data);
}

app.get('/data', (req, res) => {
  const data = readDataFile();
  res.status(200).json(data);
});

app.get('/v1', (req, res) => {
  const data = readDataFile();

  const nestedV1 = createNestedEncryptedDataV1(data);

  res.status(200).json({
    [Date.now()]: nestedV1,
  });
});

app.get('/v2', (req, res) => {
  const data = readDataFile();

  const nestedV2 = createNestedEncryptedDataV2(data);

  res.status(200).json({
    [Date.now()]: nestedV2,
  });
});

app.get('/v3', (req, res) => {
  const data = readDataFile();

  const nestedV3 = createNestedEncryptedDataV3(data);

  res.status(200).json({
    [Date.now()]: nestedV3,
  });
});

app.get('/data', (req, res) => {
  const data = readDataFile();
  res.status(200).json(data);
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
