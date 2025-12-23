import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface IndexData {
  id: string;
  name: string;
  encryptedValue: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  timestamp: number;
  creator: string;
  isVerified: boolean;
  decryptedValue: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [indices, setIndices] = useState<IndexData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingIndex, setCreatingIndex] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newIndexData, setNewIndexData] = useState({ 
    name: "", 
    encryptedValue: "", 
    publicValue1: "", 
    publicValue2: "", 
    description: "" 
  });
  const [selectedIndex, setSelectedIndex] = useState<IndexData | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [chartData, setChartData] = useState<number[]>([65, 59, 80, 81, 56, 55, 40, 78, 92, 85, 70, 65]);
  const [operationHistory, setOperationHistory] = useState<Array<{action: string; time: string; hash?: string}>>([]);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setIndices([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const indicesList: IndexData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          indicesList.push({
            id: businessId,
            name: businessData.name,
            encryptedValue: businessId,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setIndices(indicesList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setIndices([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create indices" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing..." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createIndex = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingIndex(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating index with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const indexValue = parseInt(newIndexData.encryptedValue) || 0;
      const businessId = `index-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, indexValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newIndexData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newIndexData.publicValue1) || 0,
        parseInt(newIndexData.publicValue2) || 0,
        newIndexData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Index created!" });
      addOperationHistory("Index Created", businessId);
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewIndexData({ name: "", encryptedValue: "", publicValue1: "", publicValue2: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingIndex(false); 
    }
  };

  const handleDecryptClick = async (indexId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(indexId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        addOperationHistory("Data Verified", businessId);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addOperationHistory("Data Decrypted", businessId);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "FHE system available" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        addOperationHistory("System Check", "FHE Available");
      }
    } catch (e) {
      console.error('Availability check failed:', e);
    }
  };

  const filteredIndices = indices.filter(index => 
    index.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    index.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const addOperationHistory = (action: string, hash?: string) => {
    const newEntry = {
      action,
      time: new Date().toLocaleTimeString(),
      hash: hash ? `${hash.substring(0, 8)}...` : undefined
    };
    setOperationHistory(prev => [newEntry, ...prev.slice(0, 9)]);
  };

  const renderStats = () => {
    const totalIndices = indices.length;
    const verifiedIndices = indices.filter(i => i.isVerified).length;
    const avgValue = indices.length > 0 
      ? indices.reduce((sum, i) => sum + i.publicValue1, 0) / indices.length 
      : 0;
    const totalVolume = indices.reduce((sum, i) => sum + i.publicValue2, 0);

    return (
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Indices</div>
          <div className="stat-value">{totalIndices}</div>
          <div className="stat-change">+{indices.length} total</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">FHE Verified</div>
          <div className="stat-value">{verifiedIndices}</div>
          <div className="stat-change">{indices.length > 0 ? `${Math.round((verifiedIndices/indices.length)*100)}%` : '0%'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Value</div>
          <div className="stat-value">{avgValue.toFixed(2)}</div>
          <div className="stat-change">Index points</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Volume</div>
          <div className="stat-value">{totalVolume}</div>
          <div className="stat-change">Managed assets</div>
        </div>
      </div>
    );
  };

  const renderChart = () => {
    return (
      <div className="chart-container">
        <div className="chart-header">
          <h3>Index Performance</h3>
          <div className="chart-legend">
            <span className="legend-item"><span className="legend-dot primary"></span>Index Value</span>
            <span className="legend-item"><span className="legend-dot secondary"></span>Market Avg</span>
          </div>
        </div>
        <div className="chart-content">
          <div className="chart-y-axis">
            {[100, 80, 60, 40, 20, 0].map(val => (
              <div key={val} className="y-tick">{val}</div>
            ))}
          </div>
          <div className="chart-main">
            <div className="chart-bars">
              {chartData.map((value, index) => (
                <div key={index} className="chart-bar-container">
                  <div 
                    className="chart-bar primary" 
                    style={{ height: `${value}%` }}
                    onMouseEnter={(e) => {
                      const tooltip = document.createElement('div');
                      tooltip.className = 'chart-tooltip';
                      tooltip.textContent = `Day ${index + 1}: ${value}`;
                      tooltip.style.position = 'absolute';
                      tooltip.style.top = '-30px';
                      tooltip.style.left = '50%';
                      tooltip.style.transform = 'translateX(-50%)';
                      e.currentTarget.appendChild(tooltip);
                    }}
                    onMouseLeave={(e) => {
                      const tooltip = e.currentTarget.querySelector('.chart-tooltip');
                      if (tooltip) e.currentTarget.removeChild(tooltip);
                    }}
                  ></div>
                  <div 
                    className="chart-bar secondary" 
                    style={{ height: `${Math.min(100, value + 20 - index * 3)}%` }}
                  ></div>
                </div>
              ))}
            </div>
            <div className="chart-x-axis">
              {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, index) => (
                <div key={index} className="x-tick">{month}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="loading-spinner"></div>
      <p>Loading Index Elite...</p>
    </div>
  );

  return (
    <div className="app-container">
      <div className="sidebar left-sidebar">
        <div className="logo-section">
          <div className="logo">IE</div>
          <h1 className="logo-text">IndexElite</h1>
          <div className="tagline">Confidential Rebalancer</div>
        </div>
        
        <div className="wallet-section">
          <ConnectButton accountStatus="address" chainStatus="icon" showBalance={true}/>
        </div>
        
        <div className="search-section">
          <div className="search-box">
            <input
              type="text"
              placeholder="Search indices..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
            <span className="search-icon">🔍</span>
          </div>
        </div>
        
        <div className="nav-tabs">
          <button 
            className={`nav-tab ${activeTab === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveTab("dashboard")}
          >
            Dashboard
          </button>
          <button 
            className={`nav-tab ${activeTab === "indices" ? "active" : ""}`}
            onClick={() => setActiveTab("indices")}
          >
            All Indices
          </button>
          <button 
            className={`nav-tab ${activeTab === "history" ? "active" : ""}`}
            onClick={() => setActiveTab("history")}
          >
            History
          </button>
        </div>
        
        <button 
          onClick={handleCreateClick} 
          className={`create-index-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
        >
          + New Index
        </button>
        
        <div className="operation-history">
          <h3>Recent Operations</h3>
          <div className="history-list">
            {operationHistory.length === 0 ? (
              <div className="empty-history">No operations yet</div>
            ) : (
              operationHistory.map((op, idx) => (
                <div key={idx} className="history-item">
                  <div className="history-action">{op.action}</div>
                  <div className="history-time">{op.time}</div>
                  {op.hash && <div className="history-hash">{op.hash}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      
      <div className="main-content">
        <div className="main-header">
          <h2>Index Performance Dashboard</h2>
          <div className="header-actions">
            <button 
              onClick={handleCheckAvailability} 
              className="action-btn"
              disabled={!isConnected}
            >
              Check FHE
            </button>
            <button 
              onClick={loadData} 
              className="action-btn refresh"
              disabled={isRefreshing}
            >
              {isRefreshing ? "..." : "Refresh"}
            </button>
          </div>
        </div>
        
        {renderStats()}
        
        <div className="chart-section">
          {renderChart()}
        </div>
        
        <div className="indices-section">
          <div className="section-header">
            <h3>FHE Encrypted Indices</h3>
            <div className="section-stats">
              <span className="stat-badge total">{indices.length} Total</span>
              <span className="stat-badge verified">{indices.filter(i => i.isVerified).length} Verified</span>
            </div>
          </div>
          
          <div className="indices-grid">
            {filteredIndices.length === 0 ? (
              <div className="empty-indices">
                <p>No indices found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                >
                  {!isConnected ? "Connect to Create" : "Create First Index"}
                </button>
              </div>
            ) : (
              filteredIndices.map((index) => (
                <div 
                  className={`index-card ${index.isVerified ? "verified" : ""}`} 
                  key={index.id}
                  onClick={() => setSelectedIndex(index)}
                >
                  <div className="index-header">
                    <div className="index-name">{index.name}</div>
                    <div className={`index-status ${index.isVerified ? "verified" : "encrypted"}`}>
                      {index.isVerified ? "✓ Verified" : "🔒 Encrypted"}
                    </div>
                  </div>
                  <div className="index-values">
                    <div className="value-item">
                      <span>Public Value:</span>
                      <strong>{index.publicValue1}</strong>
                    </div>
                    <div className="value-item">
                      <span>Volume:</span>
                      <strong>{index.publicValue2}</strong>
                    </div>
                  </div>
                  <div className="index-description">{index.description}</div>
                  <div className="index-footer">
                    <div className="index-creator">{index.creator.substring(0, 6)}...{index.creator.substring(38)}</div>
                    <div className="index-time">{new Date(index.timestamp * 1000).toLocaleDateString()}</div>
                  </div>
                  {!index.isVerified && isConnected && (
                    <button 
                      className="verify-btn small"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDecryptClick(index.id);
                      }}
                      disabled={fheIsDecrypting}
                    >
                      {fheIsDecrypting ? "Decrypting..." : "Verify"}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      
      <div className="sidebar right-sidebar">
        <div className="info-panel">
          <h3>FHE Process</h3>
          <div className="process-steps">
            <div className="process-step">
              <div className="step-number">1</div>
              <div className="step-content">
                <h4>Encrypt Integer</h4>
                <p>Values encrypted with FHE 🔐</p>
              </div>
            </div>
            <div className="step-arrow">→</div>
            <div className="process-step">
              <div className="step-number">2</div>
              <div className="step-content">
                <h4>On-chain Storage</h4>
                <p>Encrypted data stored publicly</p>
              </div>
            </div>
            <div className="step-arrow">→</div>
            <div className="process-step">
              <div className="step-number">3</div>
              <div className="step-content">
                <h4>Client Decrypt</h4>
                <p>Offline decryption with SDK</p>
              </div>
            </div>
            <div className="step-arrow">→</div>
            <div className="process-step">
              <div className="step-number">4</div>
              <div className="step-content">
                <h4>On-chain Verify</h4>
                <p>FHE.checkSignatures validation</p>
              </div>
            </div>
          </div>
        </div>
        
        <div className="info-panel">
          <h3>System Status</h3>
          <div className="status-list">
            <div className="status-item">
              <span className="status-label">FHE System</span>
              <span className="status-indicator active"></span>
              <span className="status-text">Online</span>
            </div>
            <div className="status-item">
              <span className="status-label">Wallet</span>
              <span className={`status-indicator ${isConnected ? "active" : "inactive"}`}></span>
              <span className="status-text">{isConnected ? "Connected" : "Disconnected"}</span>
            </div>
            <div className="status-item">
              <span className="status-label">FHEVM</span>
              <span className={`status-indicator ${isInitialized ? "active" : "inactive"}`}></span>
              <span className="status-text">{isInitialized ? "Ready" : "Initializing"}</span>
            </div>
            <div className="status-item">
              <span className="status-label">Data Sync</span>
              <span className="status-indicator active"></span>
              <span className="status-text">Live</span>
            </div>
          </div>
        </div>
        
        <div className="info-panel">
          <h3>Quick Actions</h3>
          <div className="action-buttons">
            <button 
              onClick={handleCheckAvailability} 
              className="quick-action-btn"
              disabled={!isConnected}
            >
              Check System
            </button>
            <button 
              onClick={loadData} 
              className="quick-action-btn"
              disabled={isRefreshing}
            >
              Refresh Data
            </button>
            <button 
              onClick={() => {
                if (indices.length > 0) {
                  setSelectedIndex(indices[0]);
                }
              }}
              className="quick-action-btn"
              disabled={indices.length === 0}
            >
              View First
            </button>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Create New Index</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="form-group">
                <label>Index Name *</label>
                <input 
                  type="text" 
                  value={newIndexData.name} 
                  onChange={(e) => setNewIndexData({...newIndexData, name: e.target.value})} 
                  placeholder="Enter index name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Encrypted Value (Integer) *</label>
                <input 
                  type="number" 
                  value={newIndexData.encryptedValue} 
                  onChange={(e) => setNewIndexData({...newIndexData, encryptedValue: e.target.value})} 
                  placeholder="Enter integer value..." 
                  min="0"
                  step="1"
                />
                <div className="input-hint">🔐 FHE Encrypted Integer</div>
              </div>
              
              <div className="form-row">
                <div className="form-group half">
                  <label>Public Value 1 *</label>
                  <input 
                    type="number" 
                    value={newIndexData.publicValue1} 
                    onChange={(e) => setNewIndexData({...newIndexData, publicValue1: e.target.value})} 
                    placeholder="Public value..." 
                    min="0"
                  />
                </div>
                <div className="form-group half">
                  <label>Public Value 2 *</label>
                  <input 
                    type="number" 
                    value={newIndexData.publicValue2} 
                    onChange={(e) => setNewIndexData({...newIndexData, publicValue2: e.target.value})} 
                    placeholder="Public value..." 
                    min="0"
                  />
                </div>
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newIndexData.description} 
                  onChange={(e) => setNewIndexData({...newIndexData, description: e.target.value})} 
                  placeholder="Enter description..." 
                  rows={3}
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createIndex} 
                disabled={creatingIndex || isEncrypting || !newIndexData.name || !newIndexData.encryptedValue} 
                className="submit-btn"
              >
                {creatingIndex || isEncrypting ? "Encrypting..." : "Create Index"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedIndex && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Index Details</h2>
              <button onClick={() => setSelectedIndex(null)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="detail-header">
                <div className="detail-name">{selectedIndex.name}</div>
                <div className={`detail-status ${selectedIndex.isVerified ? "verified" : "encrypted"}`}>
                  {selectedIndex.isVerified ? "✓ Verified" : "🔒 Encrypted"}
                </div>
              </div>
              
              <div className="detail-description">{selectedIndex.description}</div>
              
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Public Value 1:</span>
                  <strong>{selectedIndex.publicValue1}</strong>
                </div>
                <div className="detail-item">
                  <span>Public Value 2:</span>
                  <strong>{selectedIndex.publicValue2}</strong>
                </div>
                <div className="detail-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedIndex.timestamp * 1000).toLocaleString()}</strong>
                </div>
                <div className="detail-item">
                  <span>Creator:</span>
                  <strong>{selectedIndex.creator.substring(0, 8)}...{selectedIndex.creator.substring(36)}</strong>
                </div>
              </div>
              
              <div className="encrypted-section">
                <h3>Encrypted Data</h3>
                <div className="encrypted-info">
                  <div className="encrypted-label">FHE Encrypted Value:</div>
                  <div className="encrypted-value">
                    {selectedIndex.isVerified ? 
                      `${selectedIndex.decryptedValue} (Verified)` : 
                      "🔒 Encrypted Integer"
                    }
                  </div>
                  {!selectedIndex.isVerified && isConnected && (
                    <button 
                      className="decrypt-btn"
                      onClick={() => handleDecryptClick(selectedIndex.id)}
                      disabled={fheIsDecrypting}
                    >
                      {fheIsDecrypting ? "Decrypting..." : "Decrypt & Verify"}
                    </button>
                  )}
                </div>
                {selectedIndex.isVerified && (
                  <div className="verified-badge">
                    ✓ On-chain Verified via FHE.checkSignatures
                  </div>
                )}
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedIndex(null)} className="close-btn">Close</button>
              {!selectedIndex.isVerified && isConnected && isInitialized && (
                <button 
                  onClick={() => handleDecryptClick(selectedIndex.id)}
                  disabled={fheIsDecrypting}
                  className="verify-btn"
                >
                  Verify On-chain
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;