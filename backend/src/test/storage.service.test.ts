const mockUploadData = jest.fn().mockResolvedValue({});
const mockGetBlockBlobClient = jest.fn().mockImplementation((name: string) => ({
  url: `https://stauratest.blob.core.windows.net/simulation-assets/${name}`,
  uploadData: mockUploadData,
}));
const mockGetContainerClient = jest.fn().mockReturnValue({
  getBlockBlobClient: mockGetBlockBlobClient,
});

jest.mock("@azure/storage-blob", () => ({
  BlobServiceClient: {
    fromConnectionString: jest.fn(() => ({
      getContainerClient: mockGetContainerClient,
    })),
  },
}));

import { sanitizeBlobName, uploadModuleAssetToAzure } from "../services/storage.service";

describe("Azure Blob Storage Service Security Tests", () => {
  const originalConn = process.env.AZURE_STORAGE_CONNECTION_STRING;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AZURE_STORAGE_CONNECTION_STRING = "DefaultEndpointsProtocol=https;AccountName=test;AccountKey=test;EndpointSuffix=core.windows.net";
  });

  afterAll(() => {
    process.env.AZURE_STORAGE_CONNECTION_STRING = originalConn;
  });

  it("sanitizes path traversal attempts in filenames", () => {
    const name = sanitizeBlobName("../../etc/passwd.pdf", "NOM-029 Seguridad Eléctrica!");
    expect(name).toMatch(/^modules\/\d+-[a-f0-9]+-nom-029-seguridad-elctrica\.pdf$/);
    expect(name).not.toContain("..");
  });

  it("rejects disallowed MIME types like text/html or image/svg+xml (prevents stored XSS)", async () => {
    const fakeFile = {
      originalname: "payload.html",
      mimetype: "text/html",
      size: 128,
      buffer: Buffer.from("<script>alert(1)</script>"),
    } as Express.Multer.File;

    await expect(uploadModuleAssetToAzure(fakeFile, "Test")).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("uploads a valid PDF to Azure Blob Storage and returns its public blob URL", async () => {
    const fakeFile = {
      originalname: "nom-029-guia.pdf",
      mimetype: "application/pdf",
      size: 1024,
      buffer: Buffer.from("%PDF-1.4 mock"),
    } as Express.Multer.File;

    const result = await uploadModuleAssetToAzure(fakeFile, "SS104 Libranza");
    expect(result.storage).toBe("azure-blob");
    expect(result.url).toContain("https://stauratest.blob.core.windows.net/simulation-assets/modules/");
    expect(mockUploadData).toHaveBeenCalledTimes(1);
  });
});
