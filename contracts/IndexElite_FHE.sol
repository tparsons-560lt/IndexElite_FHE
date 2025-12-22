pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract IndexElite_FHE is ZamaEthereumConfig {
    
    struct IndexData {
        string indexName;                    
        euint32 encryptedAllocation;        
        uint256 publicValue1;          
        uint256 publicValue2;          
        string description;            
        address creator;               
        uint256 timestamp;             
        uint32 decryptedAllocation; 
        bool isVerified; 
    }
    

    mapping(string => IndexData) public indexData;
    
    string[] public indexIds;
    
    event IndexDataCreated(string indexed indexId, address indexed creator);
    event DecryptionVerified(string indexed indexId, uint32 decryptedAllocation);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createIndexData(
        string calldata indexId,
        string calldata indexName,
        externalEuint32 encryptedAllocation,
        bytes calldata inputProof,
        uint256 publicValue1,
        uint256 publicValue2,
        string calldata description
    ) external {
        require(bytes(indexData[indexId].indexName).length == 0, "Index data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedAllocation, inputProof)), "Invalid encrypted input");
        
        indexData[indexId] = IndexData({
            indexName: indexName,
            encryptedAllocation: FHE.fromExternal(encryptedAllocation, inputProof),
            publicValue1: publicValue1,
            publicValue2: publicValue2,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedAllocation: 0,
            isVerified: false
        });
        
        FHE.allowThis(indexData[indexId].encryptedAllocation);
        
        FHE.makePubliclyDecryptable(indexData[indexId].encryptedAllocation);
        
        indexIds.push(indexId);
        
        emit IndexDataCreated(indexId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata indexId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(indexData[indexId].indexName).length > 0, "Index data does not exist");
        require(!indexData[indexId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(indexData[indexId].encryptedAllocation);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        indexData[indexId].decryptedAllocation = decodedValue;
        indexData[indexId].isVerified = true;
        
        emit DecryptionVerified(indexId, decodedValue);
    }
    
    function getEncryptedAllocation(string calldata indexId) external view returns (euint32) {
        require(bytes(indexData[indexId].indexName).length > 0, "Index data does not exist");
        return indexData[indexId].encryptedAllocation;
    }
    
    function getIndexData(string calldata indexId) external view returns (
        string memory indexName,
        uint256 publicValue1,
        uint256 publicValue2,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedAllocation
    ) {
        require(bytes(indexData[indexId].indexName).length > 0, "Index data does not exist");
        IndexData storage data = indexData[indexId];
        
        return (
            data.indexName,
            data.publicValue1,
            data.publicValue2,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedAllocation
        );
    }
    
    function getAllIndexIds() external view returns (string[] memory) {
        return indexIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}